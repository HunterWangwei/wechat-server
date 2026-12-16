package controller

import (
	"crypto/sha1"
	"encoding/hex"
	"encoding/xml"
	"fmt"
	"net/http"
	"net/http/httptest"
	"sort"
	"strconv"
	"strings"
	"testing"
	"time"
	"wechat-server/common"

	"github.com/gin-gonic/gin"
)

func computeTestWeChatSignature(token, timestamp, nonce string) string {
	arr := []string{token, timestamp, nonce}
	sort.Strings(arr)
	hash := sha1.Sum([]byte(strings.Join(arr, "")))
	return hex.EncodeToString(hash[:])
}

func setupWeChatTestRouter() *gin.Engine {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.GET("/api/wechat", WeChatVerification)
	r.POST("/api/wechat", ProcessWeChatMessage)
	return r
}

func setWeChatTestConfig(t *testing.T, token, ownerID, appID, aesKey string) {
	t.Helper()
	common.ResetWeChatCodeCooldownForTest()
	common.OptionMapRWMutex.Lock()
	origToken := common.WeChatToken
	origOwner := common.WeChatOwnerID
	origAppID := common.WeChatAppID
	origAES := common.WeChatEncodingAESKey
	common.WeChatToken = token
	common.WeChatOwnerID = ownerID
	common.WeChatAppID = appID
	common.WeChatEncodingAESKey = aesKey
	common.OptionMapRWMutex.Unlock()
	t.Cleanup(func() {
		common.ResetWeChatCodeCooldownForTest()
		common.OptionMapRWMutex.Lock()
		common.WeChatToken = origToken
		common.WeChatOwnerID = origOwner
		common.WeChatAppID = origAppID
		common.WeChatEncodingAESKey = origAES
		common.OptionMapRWMutex.Unlock()
	})
}

func TestWeChatVerification(t *testing.T) {
	r := setupWeChatTestRouter()
	now := strconv.FormatInt(time.Now().Unix(), 10)
	nonce := "123456"

	t.Run("rejects when token is empty", func(t *testing.T) {
		setWeChatTestConfig(t, "", "", "", "")
		sig := computeTestWeChatSignature("", now, nonce)
		req := httptest.NewRequest(http.MethodGet, fmt.Sprintf("/api/wechat?signature=%s&timestamp=%s&nonce=%s&echostr=hello", sig, now, nonce), nil)
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		if w.Code != http.StatusForbidden {
			t.Fatalf("expected 403, got %d", w.Code)
		}
	})

	t.Run("accepts valid signature", func(t *testing.T) {
		setWeChatTestConfig(t, "secret-token", "", "", "")
		sig := computeTestWeChatSignature("secret-token", now, nonce)
		req := httptest.NewRequest(http.MethodGet, fmt.Sprintf("/api/wechat?signature=%s&timestamp=%s&nonce=%s&echostr=hello", sig, now, nonce), nil)
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		if w.Code != http.StatusOK || w.Body.String() != "hello" {
			t.Fatalf("expected 200 'hello', got %d %q", w.Code, w.Body.String())
		}
	})

	t.Run("rejects expired timestamp", func(t *testing.T) {
		setWeChatTestConfig(t, "secret-token", "", "", "")
		oldTs := strconv.FormatInt(time.Now().Add(-10*time.Minute).Unix(), 10)
		sig := computeTestWeChatSignature("secret-token", oldTs, nonce)
		req := httptest.NewRequest(http.MethodGet, fmt.Sprintf("/api/wechat?signature=%s&timestamp=%s&nonce=%s&echostr=hello", sig, oldTs, nonce), nil)
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		if w.Code != http.StatusForbidden {
			t.Fatalf("expected 403, got %d", w.Code)
		}
	})
}

func TestProcessWeChatMessageSecurity(t *testing.T) {
	r := setupWeChatTestRouter()
	now := strconv.FormatInt(time.Now().Unix(), 10)
	nonce := "987654"
	validOpenID := "o6_bmjrPTlm6_2sgVt7hMZOPfL2M"
	validOwnerID := "gh_123456789abc"
	validAppID := "wx1234567890abcdef"
	validAESKey := "abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG"

	makeXML := func(toUser, fromUser, content string) string {
		return fmt.Sprintf(
			`<xml><ToUserName><![CDATA[%s]]></ToUserName><FromUserName><![CDATA[%s]]></FromUserName><CreateTime>%s</CreateTime><MsgType><![CDATA[text]]></MsgType><Content><![CDATA[%s]]></Content></xml>`,
			toUser, fromUser, now, content,
		)
	}

	t.Run("rejects unsigned POST callback", func(t *testing.T) {
		setWeChatTestConfig(t, "secret-token", validOwnerID, "", "")
		req := httptest.NewRequest(http.MethodPost, "/api/wechat", strings.NewReader(makeXML(validOwnerID, validOpenID, "验证码")))
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		if w.Code != http.StatusForbidden {
			t.Fatalf("expected 403, got %d", w.Code)
		}
	})

	t.Run("rejects POST callback with invalid signature", func(t *testing.T) {
		setWeChatTestConfig(t, "secret-token", validOwnerID, "", "")
		req := httptest.NewRequest(http.MethodPost, fmt.Sprintf("/api/wechat?signature=deadbeef&timestamp=%s&nonce=%s", now, nonce), strings.NewReader(makeXML(validOwnerID, validOpenID, "验证码")))
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		if w.Code != http.StatusForbidden {
			t.Fatalf("expected 403, got %d", w.Code)
		}
	})

	t.Run("rejects POST callback with mismatched ToUserName", func(t *testing.T) {
		setWeChatTestConfig(t, "secret-token", validOwnerID, "", "")
		sig := computeTestWeChatSignature("secret-token", now, nonce)
		req := httptest.NewRequest(http.MethodPost, fmt.Sprintf("/api/wechat?signature=%s&timestamp=%s&nonce=%s", sig, now, nonce), strings.NewReader(makeXML("gh_other", validOpenID, "验证码")))
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		if w.Code != http.StatusForbidden {
			t.Fatalf("expected 403, got %d", w.Code)
		}
	})

	t.Run("rejects POST callback with forged short FromUserName", func(t *testing.T) {
		setWeChatTestConfig(t, "secret-token", validOwnerID, "", "")
		sig := computeTestWeChatSignature("secret-token", now, nonce)
		req := httptest.NewRequest(http.MethodPost, fmt.Sprintf("/api/wechat?signature=%s&timestamp=%s&nonce=%s", sig, now, nonce), strings.NewReader(makeXML(validOwnerID, "oEXP5440x", "验证码")))
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		if w.Code != http.StatusForbidden {
			t.Fatalf("expected 403, got %d", w.Code)
		}
	})

	t.Run("issues verification code and enforces per-OpenID cooldown", func(t *testing.T) {
		setWeChatTestConfig(t, "secret-token", validOwnerID, "", "")
		sig := computeTestWeChatSignature("secret-token", now, nonce)
		url := fmt.Sprintf("/api/wechat?signature=%s&timestamp=%s&nonce=%s", sig, now, nonce)

		// First request issues a 6-digit code
		req1 := httptest.NewRequest(http.MethodPost, url, strings.NewReader(makeXML(validOwnerID, validOpenID, "验证码")))
		w1 := httptest.NewRecorder()
		r.ServeHTTP(w1, req1)
		if w1.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d", w1.Code)
		}
		var res1 common.WeChatMessageResponse
		if err := xml.Unmarshal(w1.Body.Bytes(), &res1); err != nil {
			t.Fatalf("failed to parse response xml: %v", err)
		}
		if len(res1.Content) != 6 {
			t.Fatalf("expected 6-digit code, got %q", res1.Content)
		}
		if gotID := common.GetWeChatIDByCode(res1.Content); gotID != validOpenID {
			t.Fatalf("expected openID %q, got %q", validOpenID, gotID)
		}

		// Immediate second request hits 30s cooldown
		req2 := httptest.NewRequest(http.MethodPost, url, strings.NewReader(makeXML(validOwnerID, validOpenID, "验证码")))
		w2 := httptest.NewRecorder()
		r.ServeHTTP(w2, req2)
		if w2.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d", w2.Code)
		}
		var res2 common.WeChatMessageResponse
		if err := xml.Unmarshal(w2.Body.Bytes(), &res2); err != nil {
			t.Fatalf("failed to parse cooldown xml: %v", err)
		}
		if !strings.Contains(res2.Content, "频繁") {
			t.Fatalf("expected rate-limit notice, got %q", res2.Content)
		}
	})

	t.Run("issues verification code for valid signed CLICK event", func(t *testing.T) {
		setWeChatTestConfig(t, "secret-token", "", "", "")
		sig := computeTestWeChatSignature("secret-token", now, nonce)
		body := fmt.Sprintf(
			`<xml><ToUserName><![CDATA[%s]]></ToUserName><FromUserName><![CDATA[%s]]></FromUserName><CreateTime>%s</CreateTime><MsgType><![CDATA[event]]></MsgType><Event><![CDATA[CLICK]]></Event><EventKey><![CDATA[USER_VERIFICATION]]></EventKey></xml>`,
			validOwnerID, validOpenID, now,
		)
		req := httptest.NewRequest(http.MethodPost, fmt.Sprintf("/api/wechat?signature=%s&timestamp=%s&nonce=%s", sig, now, nonce), strings.NewReader(body))
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		if w.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d", w.Code)
		}
		var res common.WeChatMessageResponse
		if err := xml.Unmarshal(w.Body.Bytes(), &res); err != nil {
			t.Fatalf("failed to parse response xml: %v", err)
		}
		if len(res.Content) != 6 {
			t.Fatalf("expected 6-digit code, got %q", res.Content)
		}
		if gotID := common.GetWeChatIDByCode(res.Content); gotID != validOpenID {
			t.Fatalf("expected openID %q, got %q", validOpenID, gotID)
		}
	})

	t.Run("handles AES safe mode end-to-end and encrypts reply", func(t *testing.T) {
		setWeChatTestConfig(t, "secret-token", validOwnerID, validAppID, validAESKey)
		plainXML := []byte(makeXML(validOwnerID, validOpenID, "验证码"))
		encPayload, err := common.EncryptWeChatMessage(validAESKey, validAppID, plainXML)
		if err != nil {
			t.Fatalf("failed to encrypt test payload: %v", err)
		}
		sig := computeTestWeChatSignature("secret-token", now, nonce)
		msgSig := common.ComputeWeChatMsgSignature("secret-token", now, nonce, encPayload)
		body := fmt.Sprintf(`<xml><ToUserName><![CDATA[%s]]></ToUserName><Encrypt><![CDATA[%s]]></Encrypt></xml>`, validOwnerID, encPayload)

		url := fmt.Sprintf("/api/wechat?signature=%s&timestamp=%s&nonce=%s&encrypt_type=aes&msg_signature=%s", sig, now, nonce, msgSig)
		req := httptest.NewRequest(http.MethodPost, url, strings.NewReader(body))
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		if w.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d", w.Code)
		}

		var encRes common.WeChatEncryptedResponse
		if err := xml.Unmarshal(w.Body.Bytes(), &encRes); err != nil {
			t.Fatalf("failed to parse encrypted xml response: %v", err)
		}
		if !common.VerifyWeChatMsgSignature("secret-token", encRes.MsgSignature, encRes.TimeStamp, encRes.Nonce, encRes.Encrypt) {
			t.Fatalf("reply msg_signature invalid")
		}
		decryptedReply, err := common.DecryptWeChatMessage(validAESKey, validAppID, encRes.Encrypt)
		if err != nil {
			t.Fatalf("failed to decrypt reply: %v", err)
		}
		var reply common.WeChatMessageResponse
		if err := xml.Unmarshal(decryptedReply, &reply); err != nil {
			t.Fatalf("failed to unmarshal decrypted reply: %v", err)
		}
		if len(reply.Content) != 6 {
			t.Fatalf("expected 6-digit code in decrypted reply, got %q", reply.Content)
		}
		if gotID := common.GetWeChatIDByCode(reply.Content); gotID != validOpenID {
			t.Fatalf("expected openID %q, got %q", validOpenID, gotID)
		}
	})

	t.Run("rejects AES safe mode with invalid msg_signature", func(t *testing.T) {
		setWeChatTestConfig(t, "secret-token", validOwnerID, validAppID, validAESKey)
		plainXML := []byte(makeXML(validOwnerID, validOpenID, "验证码"))
		encPayload, err := common.EncryptWeChatMessage(validAESKey, validAppID, plainXML)
		if err != nil {
			t.Fatalf("failed to encrypt test payload: %v", err)
		}
		sig := computeTestWeChatSignature("secret-token", now, nonce)
		body := fmt.Sprintf(`<xml><ToUserName><![CDATA[%s]]></ToUserName><Encrypt><![CDATA[%s]]></Encrypt></xml>`, validOwnerID, encPayload)

		url := fmt.Sprintf("/api/wechat?signature=%s&timestamp=%s&nonce=%s&encrypt_type=aes&msg_signature=badbadbad", sig, now, nonce)
		req := httptest.NewRequest(http.MethodPost, url, strings.NewReader(body))
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		if w.Code != http.StatusForbidden {
			t.Fatalf("expected 403, got %d", w.Code)
		}
	})
}
