package controller

import (
	"crypto/sha1"
	"crypto/subtle"
	"encoding/hex"
	"encoding/xml"
	"github.com/gin-gonic/gin"
	"net/http"
	"sort"
	"strconv"
	"strings"
	"time"
	"wechat-server/common"
)

const weChatSignatureMaxSkewSeconds int64 = 300

type wechatResponse struct {
	ErrCode int    `json:"errcode"`
	ErrMsg  string `json:"errmsg"`
}

func getWeChatSecurityConfig() (token string, ownerID string) {
	common.OptionMapRWMutex.RLock()
	defer common.OptionMapRWMutex.RUnlock()
	return strings.TrimSpace(common.WeChatToken), strings.TrimSpace(common.WeChatOwnerID)
}

func verifyWeChatSignatureAt(token, signature, timestamp, nonce string, now time.Time) bool {
	token = strings.TrimSpace(token)
	signature = strings.ToLower(strings.TrimSpace(signature))
	timestamp = strings.TrimSpace(timestamp)
	nonce = strings.TrimSpace(nonce)
	if token == "" || signature == "" || timestamp == "" || nonce == "" {
		return false
	}
	ts, err := strconv.ParseInt(timestamp, 10, 64)
	if err != nil {
		return false
	}
	skew := now.Unix() - ts
	if skew < -weChatSignatureMaxSkewSeconds || skew > weChatSignatureMaxSkewSeconds {
		return false
	}
	arr := []string{token, timestamp, nonce}
	sort.Strings(arr)
	str := strings.Join(arr, "")
	hash := sha1.Sum([]byte(str))
	hexStr := hex.EncodeToString(hash[:])
	return subtle.ConstantTimeCompare([]byte(signature), []byte(hexStr)) == 1
}

func verifyWeChatRequest(c *gin.Context, token string) bool {
	return verifyWeChatSignatureAt(
		token,
		c.Query("signature"),
		c.Query("timestamp"),
		c.Query("nonce"),
		time.Now(),
	)
}

func WeChatVerification(c *gin.Context) {
	// https://developers.weixin.qq.com/doc/offiaccount/Basic_Information/Access_Overview.html
	token, _ := getWeChatSecurityConfig()
	if verifyWeChatRequest(c, token) {
		c.String(http.StatusOK, c.Query("echostr"))
	} else {
		c.Status(http.StatusForbidden)
	}
}

func ProcessWeChatMessage(c *gin.Context) {
	token, ownerID := getWeChatSecurityConfig()
	if !verifyWeChatRequest(c, token) {
		common.SysError("rejected WeChat callback with invalid signature")
		c.Status(http.StatusForbidden)
		return
	}
	var req common.WeChatMessageRequest
	err := xml.NewDecoder(c.Request.Body).Decode(&req)
	if err != nil {
		common.SysError(err.Error())
		c.Abort()
		return
	}
	if ownerID != "" && req.ToUserName != ownerID {
		common.SysError("rejected WeChat callback with mismatched ToUserName")
		c.Status(http.StatusForbidden)
		return
	}
	if !common.IsValidWeChatOpenID(req.FromUserName) {
		common.SysError("rejected WeChat callback with invalid FromUserName")
		c.Status(http.StatusForbidden)
		return
	}
	res := common.WeChatMessageResponse{
		ToUserName:   req.FromUserName,
		FromUserName: req.ToUserName,
		CreateTime:   time.Now().Unix(),
		MsgType:      "text",
		Content:      "",
	}
	common.ProcessWeChatMessage(&req, &res)
	if res.Content == "" {
		c.String(http.StatusOK, "")
		return
	}
	c.XML(http.StatusOK, &res)
}

func GetUserIDByCode(c *gin.Context) {
	code := c.Query("code")
	if code == "" {
		c.JSON(http.StatusOK, gin.H{
			"message": "无效的参数",
			"success": false,
		})
		return
	}
	id := common.GetWeChatIDByCode(code)
	c.JSON(http.StatusOK, gin.H{
		"message": "",
		"success": true,
		"data":    id,
	})
	return
}

func GetAccessToken(c *gin.Context) {
	accessToken, expiration := common.GetAccessTokenAndExpirationSeconds()
	c.JSON(http.StatusOK, gin.H{
		"success":      true,
		"message":      "",
		"access_token": accessToken,
		"expiration":   expiration,
	})
}
