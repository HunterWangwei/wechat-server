package controller

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"wechat-server/common"

	"github.com/gin-gonic/gin"
)

func TestGetOptionsReturnsAllOptionsInPlaintext(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.GET("/api/option/", GetOptions)

	common.OptionMapRWMutex.Lock()
	origMap := common.OptionMap
	common.OptionMap = map[string]string{
		"WeChatToken":          "my-wechat-token",
		"WeChatAppID":          "wx1234567890",
		"WeChatAppSecret":      "my-app-secret",
		"WeChatEncodingAESKey": "my-aes-key",
		"WeChatOwnerID":        "gh_123456789abc",
		"SMTPToken":            "smtp-secret",
		"GitHubClientSecret":   "gh-secret",
	}
	common.OptionMapRWMutex.Unlock()
	t.Cleanup(func() {
		common.OptionMapRWMutex.Lock()
		common.OptionMap = origMap
		common.OptionMapRWMutex.Unlock()
	})

	req := httptest.NewRequest(http.MethodGet, "/api/option/", nil)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", w.Code)
	}

	var resp struct {
		Success bool `json:"success"`
		Data    []struct {
			Key   string `json:"key"`
			Value string `json:"value"`
		} `json:"data"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("failed to decode response: %v", err)
	}
	if !resp.Success {
		t.Fatalf("expected success=true")
	}

	got := make(map[string]string, len(resp.Data))
	for _, item := range resp.Data {
		got[item.Key] = item.Value
	}

	for k, want := range map[string]string{
		"WeChatToken":          "my-wechat-token",
		"WeChatAppSecret":      "my-app-secret",
		"WeChatEncodingAESKey": "my-aes-key",
		"SMTPToken":            "smtp-secret",
		"GitHubClientSecret":   "gh-secret",
	} {
		if got[k] != want {
			t.Fatalf("expected %s=%q, got %q", k, want, got[k])
		}
	}
}
