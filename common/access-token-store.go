package common

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"
)

type accessTokenStore struct {
	AccessToken       string
	Mutex             sync.RWMutex
	ExpirationSeconds int
	ExpiresAt         time.Time
	LastRefreshedAt   int64
	LastError         string
}

type AccessTokenStatus struct {
	Valid            bool   `json:"valid"`
	ExpiresInSeconds int    `json:"expires_in_seconds"`
	LastRefreshedAt  int64  `json:"last_refreshed_at"`
	LastError        string `json:"last_error"`
}

type accessTokenResponse struct {
	AccessToken string `json:"access_token"`
	ExpiresIn   int    `json:"expires_in"`
	ErrCode     int    `json:"errcode"`
	ErrMsg      string `json:"errmsg"`
}

var s accessTokenStore

func InitAccessTokenStore() {
	go func() {
		for {
			ok := RefreshAccessToken()
			s.Mutex.RLock()
			sleepDuration := 60
			if ok && s.ExpirationSeconds > 360 {
				// Refresh 5 minutes before expiry to avoid edge-of-expiry failures
				sleepDuration = s.ExpirationSeconds - 300
			} else if ok && s.ExpirationSeconds > 60 {
				sleepDuration = s.ExpirationSeconds / 2
			}
			s.Mutex.RUnlock()
			time.Sleep(time.Duration(sleepDuration) * time.Second)
		}
	}()
}

func RefreshAccessToken() bool {
	// https://developers.weixin.qq.com/doc/offiaccount/Basic_Information/Get_access_token.html
	OptionMapRWMutex.RLock()
	appID := strings.TrimSpace(WeChatAppID)
	appSecret := strings.TrimSpace(WeChatAppSecret)
	OptionMapRWMutex.RUnlock()

	if appID == "" || appSecret == "" {
		s.Mutex.Lock()
		s.LastError = "未配置 AppID 或 AppSecret"
		s.Mutex.Unlock()
		return false
	}

	client := http.Client{
		Timeout: 8 * time.Second,
	}
	endpoint := fmt.Sprintf(
		"https://api.weixin.qq.com/cgi-bin/token?grant_type=client_credential&appid=%s&secret=%s",
		url.QueryEscape(appID),
		url.QueryEscape(appSecret),
	)
	req, err := http.NewRequest(http.MethodGet, endpoint, nil)
	if err != nil {
		recordAccessTokenError("failed to create request: " + err.Error())
		return false
	}
	responseData, err := client.Do(req)
	if err != nil {
		recordAccessTokenError("failed to refresh access token: " + err.Error())
		return false
	}
	defer responseData.Body.Close()
	var res accessTokenResponse
	if err := json.NewDecoder(responseData.Body).Decode(&res); err != nil {
		recordAccessTokenError("failed to decode access token response: " + err.Error())
		return false
	}
	if res.ErrCode != 0 || res.AccessToken == "" {
		errMsg := fmt.Sprintf("wechat errcode=%d errmsg=%s", res.ErrCode, res.ErrMsg)
		recordAccessTokenError("failed to refresh access token: " + errMsg)
		return false
	}

	now := time.Now()
	s.Mutex.Lock()
	s.AccessToken = res.AccessToken
	s.ExpirationSeconds = res.ExpiresIn
	s.ExpiresAt = now.Add(time.Duration(res.ExpiresIn) * time.Second)
	s.LastRefreshedAt = now.Unix()
	s.LastError = ""
	s.Mutex.Unlock()
	SysLog(fmt.Sprintf("access token refreshed (expires_in=%ds)", res.ExpiresIn))
	return true
}

func recordAccessTokenError(msg string) {
	SysError(msg)
	s.Mutex.Lock()
	s.LastError = msg
	s.Mutex.Unlock()
}

func GetAccessTokenAndExpirationSeconds() (string, int) {
	s.Mutex.RLock()
	defer s.Mutex.RUnlock()
	if s.AccessToken == "" || s.ExpiresAt.IsZero() {
		return s.AccessToken, 0
	}
	remaining := int(time.Until(s.ExpiresAt).Seconds())
	if remaining < 0 {
		remaining = 0
	}
	return s.AccessToken, remaining
}

func GetAccessToken() string {
	s.Mutex.RLock()
	defer s.Mutex.RUnlock()
	return s.AccessToken
}

func GetAccessTokenStatus() AccessTokenStatus {
	s.Mutex.RLock()
	defer s.Mutex.RUnlock()
	remaining := 0
	if s.AccessToken != "" && !s.ExpiresAt.IsZero() {
		remaining = int(time.Until(s.ExpiresAt).Seconds())
		if remaining < 0 {
			remaining = 0
		}
	}
	return AccessTokenStatus{
		Valid:            s.AccessToken != "" && remaining > 0,
		ExpiresInSeconds: remaining,
		LastRefreshedAt:  s.LastRefreshedAt,
		LastError:        s.LastError,
	}
}
