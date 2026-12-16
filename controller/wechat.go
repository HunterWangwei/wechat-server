package controller

import (
	"crypto/sha1"
	"crypto/subtle"
	"encoding/hex"
	"encoding/xml"
	"fmt"
	"github.com/gin-gonic/gin"
	"io"
	"net/http"
	"sort"
	"strconv"
	"strings"
	"time"
	"wechat-server/common"
	"wechat-server/model"
)

const weChatSignatureMaxSkewSeconds int64 = 300

type wechatResponse struct {
	ErrCode int    `json:"errcode"`
	ErrMsg  string `json:"errmsg"`
}

func getWeChatSecurityConfig() (token, ownerID, appID, encodingAESKey string) {
	common.OptionMapRWMutex.RLock()
	defer common.OptionMapRWMutex.RUnlock()
	return strings.TrimSpace(common.WeChatToken),
		strings.TrimSpace(common.WeChatOwnerID),
		strings.TrimSpace(common.WeChatAppID),
		strings.TrimSpace(common.WeChatEncodingAESKey)
}

func verifyWeChatTimestampAt(timestamp string, now time.Time) bool {
	timestamp = strings.TrimSpace(timestamp)
	if timestamp == "" {
		return false
	}
	ts, err := strconv.ParseInt(timestamp, 10, 64)
	if err != nil {
		return false
	}
	skew := now.Unix() - ts
	return skew >= -weChatSignatureMaxSkewSeconds && skew <= weChatSignatureMaxSkewSeconds
}

func verifyWeChatSignatureAt(token, signature, timestamp, nonce string, now time.Time) bool {
	token = strings.TrimSpace(token)
	signature = strings.ToLower(strings.TrimSpace(signature))
	timestamp = strings.TrimSpace(timestamp)
	nonce = strings.TrimSpace(nonce)
	if token == "" || signature == "" || timestamp == "" || nonce == "" {
		return false
	}
	if !verifyWeChatTimestampAt(timestamp, now) {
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

func newWeChatAuditEntry(c *gin.Context) *model.WeChatAuditLog {
	encryptMode := "plain"
	if strings.EqualFold(strings.TrimSpace(c.Query("encrypt_type")), "aes") {
		encryptMode = "aes"
	}
	return &model.WeChatAuditLog{
		CreatedAt:   time.Now().Unix(),
		Method:      c.Request.Method,
		Path:        c.Request.URL.Path,
		ClientIP:    c.ClientIP(),
		UserAgent:   c.Request.UserAgent(),
		QueryParams: c.Request.URL.RawQuery,
		EncryptMode: encryptMode,
	}
}

func saveWeChatAudit(entry *model.WeChatAuditLog) {
	model.RecordWeChatAuditLog(entry)
	msg := fmt.Sprintf(
		"wechat_audit method=%s path=%s ip=%s mode=%s sig_ok=%t action=%s status=%d to=%s from=%s msg_type=%s event=%s code_issued=%t detail=%s",
		entry.Method,
		entry.Path,
		entry.ClientIP,
		entry.EncryptMode,
		entry.SignatureValid,
		entry.Action,
		entry.HTTPStatus,
		entry.ToUserName,
		entry.FromUserName,
		entry.MsgType,
		entry.Event,
		entry.CodeIssued,
		entry.Detail,
	)
	if entry.HTTPStatus >= 400 {
		common.SysError(msg)
	} else {
		common.SysLog(msg)
	}
}

func WeChatVerification(c *gin.Context) {
	// https://developers.weixin.qq.com/doc/offiaccount/Basic_Information/Access_Overview.html
	audit := newWeChatAuditEntry(c)
	token, _, _, _ := getWeChatSecurityConfig()
	if verifyWeChatRequest(c, token) {
		audit.SignatureValid = true
		audit.Action = "verify_server"
		audit.HTTPStatus = http.StatusOK
		audit.Detail = "微信服务器接入验证通过"
		saveWeChatAudit(audit)
		c.String(http.StatusOK, c.Query("echostr"))
	} else {
		audit.SignatureValid = false
		audit.Action = "rejected_signature"
		audit.HTTPStatus = http.StatusForbidden
		audit.Detail = "GET 接入验证签名失败或时间戳超出有效窗口"
		saveWeChatAudit(audit)
		c.Status(http.StatusForbidden)
	}
}

func ProcessWeChatMessage(c *gin.Context) {
	audit := newWeChatAuditEntry(c)
	token, ownerID, appID, encodingAESKey := getWeChatSecurityConfig()

	rawBytes, readErr := io.ReadAll(io.LimitReader(c.Request.Body, 1<<20))
	if readErr != nil {
		audit.Action = "rejected_xml"
		audit.HTTPStatus = http.StatusBadRequest
		audit.Detail = "读取请求体失败: " + readErr.Error()
		saveWeChatAudit(audit)
		c.AbortWithStatus(http.StatusBadRequest)
		return
	}
	audit.RawBody = string(rawBytes)

	if !verifyWeChatRequest(c, token) {
		audit.SignatureValid = false
		audit.Action = "rejected_signature"
		audit.HTTPStatus = http.StatusForbidden
		audit.Detail = "POST 回调基础签名校验失败、Token 未配置或时间戳超出 ±5 分钟窗口"
		saveWeChatAudit(audit)
		c.Status(http.StatusForbidden)
		return
	}
	audit.SignatureValid = true

	xmlPayload := rawBytes
	isAESMode := audit.EncryptMode == "aes"
	if isAESMode {
		var encReq common.WeChatEncryptedRequest
		if err := xml.Unmarshal(rawBytes, &encReq); err != nil || strings.TrimSpace(encReq.Encrypt) == "" {
			audit.Action = "rejected_decrypt"
			audit.HTTPStatus = http.StatusForbidden
			audit.Detail = "AES 安全模式解析加密报文失败"
			saveWeChatAudit(audit)
			c.Status(http.StatusForbidden)
			return
		}
		if !common.VerifyWeChatMsgSignature(token, c.Query("msg_signature"), c.Query("timestamp"), c.Query("nonce"), encReq.Encrypt) {
			audit.SignatureValid = false
			audit.Action = "rejected_signature"
			audit.HTTPStatus = http.StatusForbidden
			audit.Detail = "AES 安全模式 msg_signature 校验失败"
			saveWeChatAudit(audit)
			c.Status(http.StatusForbidden)
			return
		}
		decrypted, err := common.DecryptWeChatMessage(encodingAESKey, appID, encReq.Encrypt)
		if err != nil {
			audit.Action = "rejected_decrypt"
			audit.HTTPStatus = http.StatusForbidden
			audit.Detail = "AES 安全模式解密失败: " + err.Error()
			saveWeChatAudit(audit)
			c.Status(http.StatusForbidden)
			return
		}
		xmlPayload = decrypted
		audit.DecryptedBody = string(decrypted)
	}

	var req common.WeChatMessageRequest
	if err := xml.Unmarshal(xmlPayload, &req); err != nil {
		audit.Action = "rejected_xml"
		audit.HTTPStatus = http.StatusBadRequest
		audit.Detail = "XML 解析失败: " + err.Error()
		saveWeChatAudit(audit)
		c.AbortWithStatus(http.StatusBadRequest)
		return
	}

	audit.ToUserName = req.ToUserName
	audit.FromUserName = req.FromUserName
	audit.MsgType = req.MsgType
	audit.Event = req.Event
	audit.EventKey = req.EventKey
	audit.MsgId = req.MsgId
	audit.Content = req.Content

	if ownerID != "" && req.ToUserName != ownerID {
		audit.Action = "rejected_to_user"
		audit.HTTPStatus = http.StatusForbidden
		audit.Detail = fmt.Sprintf("ToUserName(%s) 与配置的公众号原始 ID(%s) 不匹配", req.ToUserName, ownerID)
		saveWeChatAudit(audit)
		c.Status(http.StatusForbidden)
		return
	}
	if !common.IsValidWeChatOpenID(req.FromUserName) {
		audit.Action = "rejected_from_user"
		audit.HTTPStatus = http.StatusForbidden
		audit.Detail = fmt.Sprintf("FromUserName(%s) 不符合微信 OpenID 格式规范", req.FromUserName)
		saveWeChatAudit(audit)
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
	action := common.ProcessWeChatMessage(&req, &res)
	audit.Action = action
	audit.HTTPStatus = http.StatusOK
	switch action {
	case common.WeChatActionIssueCode:
		audit.CodeIssued = true
		audit.Detail = "已生成 6 位登录验证码并返回给微信用户"
	case common.WeChatActionRateLimited:
		audit.Detail = "同一 OpenID 请求过于频繁，已触发 30 秒冷却限流"
	default:
		audit.Detail = "非验证码触发消息，已正常忽略"
	}
	saveWeChatAudit(audit)

	if res.Content == "" {
		c.String(http.StatusOK, "")
		return
	}
	if isAESMode {
		plainResp, err := xml.Marshal(&res)
		if err != nil {
			common.SysError("failed to marshal wechat reply xml: " + err.Error())
			c.String(http.StatusOK, "")
			return
		}
		encrypted, err := common.EncryptWeChatMessage(encodingAESKey, appID, plainResp)
		if err != nil {
			common.SysError("failed to encrypt wechat reply xml: " + err.Error())
			c.String(http.StatusOK, "")
			return
		}
		ts := strconv.FormatInt(time.Now().Unix(), 10)
		nonce := common.GenerateVerificationCode(12)
		encResp := common.WeChatEncryptedResponse{
			Encrypt:      encrypted,
			MsgSignature: common.ComputeWeChatMsgSignature(token, ts, nonce, encrypted),
			TimeStamp:    ts,
			Nonce:        nonce,
		}
		c.XML(http.StatusOK, &encResp)
		return
	}
	c.XML(http.StatusOK, &res)
}

func GetUserIDByCode(c *gin.Context) {
	code := c.Query("code")
	audit := &model.WeChatAuditLog{
		CreatedAt:      time.Now().Unix(),
		Method:         c.Request.Method,
		Path:           c.Request.URL.Path,
		ClientIP:       c.ClientIP(),
		UserAgent:      c.Request.UserAgent(),
		QueryParams:    "code=******",
		EncryptMode:    "internal",
		SignatureValid: true,
		HTTPStatus:     http.StatusOK,
	}
	if code == "" {
		audit.Action = "exchange_code_miss"
		audit.Detail = "缺少 code 参数"
		saveWeChatAudit(audit)
		c.JSON(http.StatusOK, gin.H{
			"message": "无效的参数",
			"success": false,
		})
		return
	}
	id := common.GetWeChatIDByCode(code)
	audit.FromUserName = id
	if id != "" {
		audit.Action = "exchange_code"
		audit.Detail = "外部服务通过验证码成功换取微信 OpenID"
	} else {
		audit.Action = "exchange_code_miss"
		audit.Detail = "验证码无效、已过期或已被使用"
	}
	saveWeChatAudit(audit)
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

func GetWeChatAuditLogs(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	filter := model.WeChatAuditLogFilter{
		Keyword:        c.Query("keyword"),
		Action:         c.Query("action"),
		SignatureValid: c.Query("signature_valid"),
		EncryptMode:    c.Query("encrypt_mode"),
	}
	logs, total, err := model.QueryWeChatAuditLogs(filter, page, pageSize)
	if err != nil {
		c.JSON(http.StatusOK, gin.H{
			"success": false,
			"message": err.Error(),
		})
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "",
		"data": gin.H{
			"items":     logs,
			"total":     total,
			"page":      page,
			"page_size": pageSize,
		},
	})
}

func ClearWeChatAuditLogs(c *gin.Context) {
	days, _ := strconv.Atoi(c.DefaultQuery("older_than_days", "0"))
	deleted, err := model.ClearWeChatAuditLogs(days)
	if err != nil {
		c.JSON(http.StatusOK, gin.H{
			"success": false,
			"message": err.Error(),
		})
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": fmt.Sprintf("已清理 %d 条审计日志", deleted),
		"data":    deleted,
	})
}
