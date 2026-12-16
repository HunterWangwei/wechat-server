package common

import (
	"encoding/xml"
	"regexp"
)

var weChatOpenIDPattern = regexp.MustCompile(`^[A-Za-z0-9_-]{20,64}$`)

func IsValidWeChatOpenID(openID string) bool {
	return weChatOpenIDPattern.MatchString(openID)
}

type WeChatMessageRequest struct {
	XMLName      xml.Name `xml:"xml"`
	ToUserName   string   `xml:"ToUserName"`
	FromUserName string   `xml:"FromUserName"`
	CreateTime   int64    `xml:"CreateTime"`
	MsgType      string   `xml:"MsgType"`
	Content      string   `xml:"Content"`
	Event        string   `xml:"Event"`
	EventKey     string   `xml:"EventKey"`
	MsgId        int64    `xml:"MsgId"`
	MsgDataId    int64    `xml:"MsgDataId"`
	Idx          int64    `json:"idx" xml:"Idx"`
}

type WeChatMessageResponse struct {
	XMLName      xml.Name `xml:"xml"`
	ToUserName   string   `xml:"ToUserName"`
	FromUserName string   `xml:"FromUserName"`
	CreateTime   int64    `xml:"CreateTime"`
	MsgType      string   `xml:"MsgType"`
	Content      string   `xml:"Content"`
}

const (
	WeChatActionIssueCode       = "issue_code"
	WeChatActionRateLimited     = "rate_limited"
	WeChatActionIgnoreMessage   = "ignore_message"
	WeChatActionInvalidFromUser = "rejected_from_user"
)

func ProcessWeChatMessage(req *WeChatMessageRequest, res *WeChatMessageResponse) string {
	if !IsValidWeChatOpenID(req.FromUserName) {
		return WeChatActionInvalidFromUser
	}
	if req.Content == "\u9a8c\u8bc1\u7801" ||
		(req.MsgType == "event" && req.Event == "CLICK" && req.EventKey == "USER_VERIFICATION") {
		if !AllowWeChatCodeRequest(req.FromUserName) {
			res.Content = "请求过于频繁，请 30 秒后再试"
			return WeChatActionRateLimited
		}
		code := GenerateAllNumberVerificationCode(6)
		RegisterWeChatCodeAndID(code, req.FromUserName)
		res.Content = code
		return WeChatActionIssueCode
	}
	return WeChatActionIgnoreMessage
}
