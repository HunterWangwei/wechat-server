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

func setWeChatTestConfig(t *testing.T, token, ownerID string) {
	t.Helper()
	common.OptionMapRWMutex.Lock()
	origToken := common.WeChatToken
	origOwner := common.WeChatOwnerID
	common.WeChatToken = token
	common.WeChatOwnerID = ownerID
	common.OptionMapRWMutex.Unlock()
	t.Cleanup(func() {
		common.OptionMapRWMutex.Lock()
		common.WeChatToken = origToken
		common.WeChatOwnerID = origOwner
		common.OptionMapRWMutex.Unlock()
	})
}

func TestWeChatVerification(t *testing.T) {
	r := setupWeChatTestRouter()
	now := strconv.FormatInt(time.Now().Unix(), 10)
	nonce := "123456"

	t.Run("rejects when token is empty", func(t *testing.T) {
		setWeChatTestConfig(t, "", "")
		sig := computeTestWeChatSignature("", now, nonce)
		req := httptest.NewRequest(http.MethodGet, fmt.Sprintf("/api/wechat?signature=%s&timestamp=%s&nonce=%s&echostr=hello", sig, now, nonce), nil)
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		if w.Code != http.StatusForbidden {
			t.Fatalf("expected 403, got %d", w.Code)
		}
	})

	t.Run("accepts valid signature", func(t *testing.T) {
		setWeChatTestConfig(t, "secret-token", "")
		sig := computeTestWeChatSignature("secret-token", now, nonce)
		req := httptest.NewRequest(http.MethodGet, fmt.Sprintf("/api/wechat?signature=%s&timestamp=%s&nonce=%s&echostr=hello", sig, now, nonce), nil)
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		if w.Code != http.StatusOK || w.Body.String() != "hello" {
			t.Fatalf("expected 200 'hello', got %d %q", w.Code, w.Body.String())
		}
	})

	t.Run("rejects expired timestamp", func(t *testing.T) {
		setWeChatTestConfig(t, "secret-token", "")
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

	makeXML := func(toUser, fromUser, content string) string {
		return fmt.Sprintf(
			`<xml><ToUserName><![CDATA[%s]]></ToUserName><FromUserName><![CDATA[%s]]></FromUserName><CreateTime>%s</CreateTime><MsgType><![CDATA[text]]></MsgType><Content><![CDATA[%s]]></Content></xml>`,
			toUser, fromUser, now, content,
		)
	}

	t.Run("rejects unsigned POST callback", func(t *testing.T) {
		setWeChatTestConfig(t, "secret-token", validOwnerID)
		req := httptest.NewRequest(http.MethodPost, "/api/wechat", strings.NewReader(makeXML(validOwnerID, validOpenID, "验证码")))
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		if w.Code != http.StatusForbidden {
			t.Fatalf("expected 403, got %d", w.Code)
		}
	})

	t.Run("rejects POST callback with invalid signature", func(t *testing.T) {
		setWeChatTestConfig(t, "secret-token", validOwnerID)
		req := httptest.NewRequest(http.MethodPost, fmt.Sprintf("/api/wechat?signature=deadbeef&timestamp=%s&nonce=%s", now, nonce), strings.NewReader(makeXML(validOwnerID, validOpenID, "验证码")))
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		if w.Code != http.StatusForbidden {
			t.Fatalf("expected 403, got %d", w.Code)
		}
	})

	t.Run("rejects POST callback with mismatched ToUserName", func(t *testing.T) {
		setWeChatTestConfig(t, "secret-token", validOwnerID)
		sig := computeTestWeChatSignature("secret-token", now, nonce)
		req := httptest.NewRequest(http.MethodPost, fmt.Sprintf("/api/wechat?signature=%s&timestamp=%s&nonce=%s", sig, now, nonce), strings.NewReader(makeXML("gh_other", validOpenID, "验证码")))
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		if w.Code != http.StatusForbidden {
			t.Fatalf("expected 403, got %d", w.Code)
		}
	})

	t.Run("rejects POST callback with forged short FromUserName", func(t *testing.T) {
		setWeChatTestConfig(t, "secret-token", validOwnerID)
		sig := computeTestWeChatSignature("secret-token", now, nonce)
		req := httptest.NewRequest(http.MethodPost, fmt.Sprintf("/api/wechat?signature=%s&timestamp=%s&nonce=%s", sig, now, nonce), strings.NewReader(makeXML(validOwnerID, "oEXP5440x", "验证码")))
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		if w.Code != http.StatusForbidden {
			t.Fatalf("expected 403, got %d", w.Code)
		}
	})

	t.Run("issues verification code for valid signed callback", func(t *testing.T) {
		setWeChatTestConfig(t, "secret-token", validOwnerID)
		sig := computeTestWeChatSignature("secret-token", now, nonce)
		req := httptest.NewRequest(http.MethodPost, fmt.Sprintf("/api/wechat?signature=%s&timestamp=%s&nonce=%s", sig, now, nonce), strings.NewReader(makeXML(validOwnerID, validOpenID, "验证码")))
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

	t.Run("issues verification code for valid signed CLICK event", func(t *testing.T) {
		setWeChatTestConfig(t, "secret-token", "")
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
}
