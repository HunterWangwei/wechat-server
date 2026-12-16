package controller

import (
	"encoding/json"
	"fmt"
	"github.com/gin-gonic/gin"
	"net/http"
	"os"
	"strings"
	"sync"
	"time"
	"wechat-server/common"
	"wechat-server/model"
)

const (
	githubRepoOwner        = "HunterWangwei"
	githubRepoName         = "wechat-server"
	latestReleaseCacheTTL  = 10 * time.Minute
)

type LatestReleaseInfo struct {
	TagName string `json:"tag_name"`
	Name    string `json:"name"`
	Body    string `json:"body"`
	HTMLURL string `json:"html_url"`
}

var (
	latestReleaseMu        sync.RWMutex
	latestReleaseCache     *LatestReleaseInfo
	latestReleaseFetchedAt time.Time
)

func fetchLatestReleaseFromGitHubAPI(client *http.Client) (*LatestReleaseInfo, error) {
	url := fmt.Sprintf("https://api.github.com/repos/%s/%s/releases/latest", githubRepoOwner, githubRepoName)
	req, err := http.NewRequest(http.MethodGet, url, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Accept", "application/vnd.github+json")
	req.Header.Set("User-Agent", "wechat-server")
	if token := strings.TrimSpace(os.Getenv("GITHUB_TOKEN")); token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("github api returned status %d", resp.StatusCode)
	}
	var info LatestReleaseInfo
	if err := json.NewDecoder(resp.Body).Decode(&info); err != nil {
		return nil, err
	}
	if info.TagName == "" {
		return nil, fmt.Errorf("empty tag_name from github api")
	}
	if info.HTMLURL == "" {
		info.HTMLURL = fmt.Sprintf("https://github.com/%s/%s/releases/tag/%s", githubRepoOwner, githubRepoName, info.TagName)
	}
	return &info, nil
}

func fetchLatestReleaseFromWebRedirect() (*LatestReleaseInfo, error) {
	client := &http.Client{
		Timeout: 10 * time.Second,
		CheckRedirect: func(req *http.Request, via []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}
	url := fmt.Sprintf("https://github.com/%s/%s/releases/latest", githubRepoOwner, githubRepoName)
	req, err := http.NewRequest(http.MethodHead, url, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", "wechat-server")
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	loc := resp.Header.Get("Location")
	const marker = "/releases/tag/"
	idx := strings.LastIndex(loc, marker)
	if idx == -1 {
		return nil, fmt.Errorf("unexpected redirect location: %q", loc)
	}
	tag := strings.TrimSpace(loc[idx+len(marker):])
	if tag == "" {
		return nil, fmt.Errorf("empty tag in redirect location")
	}
	return &LatestReleaseInfo{
		TagName: tag,
		Name:    tag,
		Body:    "GitHub API 当前触发速率限制，已通过 Releases 页面检测到最新版本，请点击「前往 Release」查看完整更新说明。",
		HTMLURL: loc,
	}, nil
}

func GetLatestRelease(c *gin.Context) {
	latestReleaseMu.RLock()
	if latestReleaseCache != nil && time.Since(latestReleaseFetchedAt) < latestReleaseCacheTTL {
		cached := *latestReleaseCache
		latestReleaseMu.RUnlock()
		c.JSON(http.StatusOK, gin.H{
			"success": true,
			"message": "",
			"data":    cached,
		})
		return
	}
	latestReleaseMu.RUnlock()

	client := &http.Client{Timeout: 10 * time.Second}
	info, err := fetchLatestReleaseFromGitHubAPI(client)
	if err != nil {
		info, err = fetchLatestReleaseFromWebRedirect()
		if err != nil {
			c.JSON(http.StatusOK, gin.H{
				"success": false,
				"message": "检查更新失败，请直接访问 GitHub Releases 页面查看",
			})
			return
		}
	}

	latestReleaseMu.Lock()
	latestReleaseCache = info
	latestReleaseFetchedAt = time.Now()
	latestReleaseMu.Unlock()

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "",
		"data":    info,
	})
}

func GetStatus(c *gin.Context) {
	common.OptionMapRWMutex.RLock()
	tokenConfigured := common.WeChatToken != ""
	appIDConfigured := common.WeChatAppID != ""
	appSecretConfigured := common.WeChatAppSecret != ""
	ownerConfigured := common.WeChatOwnerID != ""
	serverAddress := common.ServerAddress
	registerEnabled := common.RegisterEnabled
	passwordLoginEnabled := common.PasswordLoginEnabled
	common.OptionMapRWMutex.RUnlock()

	tokenStatus := common.GetAccessTokenStatus()

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "",
		"data": gin.H{
			"version":                 common.Version,
			"start_time":              common.StartTime,
			"email_verification":      common.EmailVerificationEnabled,
			"github_oauth":            common.GitHubOAuthEnabled,
			"github_client_id":        common.GitHubClientId,
			"system_name":             common.SystemName,
			"footer_html":             common.FooterHTML,
			"server_address":          serverAddress,
			"register_enabled":        registerEnabled,
			"password_login_enabled":  passwordLoginEnabled,
			"wechat_token_configured": tokenConfigured,
			"wechat_owner_configured": ownerConfigured,
			"wechat_configured":       tokenConfigured && appIDConfigured && appSecretConfigured,
			"access_token_valid":      tokenStatus.Valid,
			"access_token_expires_in": tokenStatus.ExpiresInSeconds,
			"access_token_error":      tokenStatus.LastError,
		},
	})
	return
}

func GetNotice(c *gin.Context) {
	common.OptionMapRWMutex.RLock()
	defer common.OptionMapRWMutex.RUnlock()
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "",
		"data":    common.OptionMap["Notice"],
	})
	return
}

func SendEmailVerification(c *gin.Context) {
	email := c.Query("email")
	if err := common.Validate.Var(email, "required,email"); err != nil {
		c.JSON(http.StatusOK, gin.H{
			"success": false,
			"message": "无效的参数",
		})
		return
	}
	if model.IsEmailAlreadyTaken(email) {
		c.JSON(http.StatusOK, gin.H{
			"success": false,
			"message": "邮箱地址已被占用",
		})
		return
	}
	code := common.GenerateVerificationCode(6)
	common.RegisterVerificationCodeWithKey(email, code, common.EmailVerificationPurpose)
	subject := fmt.Sprintf("%s邮箱验证邮件", common.SystemName)
	content := fmt.Sprintf("<p>您好，你正在进行%s邮箱验证。</p>"+
		"<p>您的验证码为: <strong>%s</strong></p>"+
		"<p>验证码 %d 分钟内有效，如果不是本人操作，请忽略。</p>", common.SystemName, code, common.VerificationValidMinutes)
	err := common.SendEmail(subject, email, content)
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
	})
	return
}

func SendPasswordResetEmail(c *gin.Context) {
	email := c.Query("email")
	if err := common.Validate.Var(email, "required,email"); err != nil {
		c.JSON(http.StatusOK, gin.H{
			"success": false,
			"message": "无效的参数",
		})
		return
	}
	if !model.IsEmailAlreadyTaken(email) {
		c.JSON(http.StatusOK, gin.H{
			"success": false,
			"message": "该邮箱地址未注册",
		})
		return
	}
	code := common.GenerateVerificationCode(0)
	common.RegisterVerificationCodeWithKey(email, code, common.PasswordResetPurpose)
	link := fmt.Sprintf("%s/api/user/reset?email=%s&token=%s", common.ServerAddress, email, code)
	subject := fmt.Sprintf("%s密码重置", common.SystemName)
	content := fmt.Sprintf("<p>您好，你正在进行%s密码重置。</p>"+
		"<p>点击<a href='%s'>此处</a>系统后系统将为你生成一个新的密码，如不需要请勿点击。</p>"+
		"<p>重置链接 %d 分钟内有效，如果不是本人操作，请忽略。</p>", common.SystemName, link, common.VerificationValidMinutes)
	err := common.SendEmail(subject, email, content)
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
	})
	return
}

func SendNewPasswordEmail(c *gin.Context) {
	email := c.Query("email")
	token := c.Query("token")
	if email == "" || token == "" {
		c.JSON(http.StatusOK, gin.H{
			"success": false,
			"message": "无效的参数",
		})
		return
	}
	if !common.VerifyCodeWithKey(email, token, common.PasswordResetPurpose) {
		c.JSON(http.StatusOK, gin.H{
			"success": false,
			"message": "重置链接非法或已过期",
		})
		return
	}
	password := common.GenerateVerificationCode(12)
	subject := fmt.Sprintf("%s密码已重置", common.SystemName)
	content := fmt.Sprintf("<p>您好，系统已为您重置了密码。</p>"+
		"<p>新的密码为：<strong>%s</strong></p>"+
		"<p>请及时登录系统修改密码。</p>", password)
	err := common.SendEmail(subject, email, content)
	if err != nil {
		c.JSON(http.StatusOK, gin.H{
			"success": false,
			"message": err.Error(),
		})
		return
	}
	err = model.ResetUserPasswordByEmail(email, password)
	if err != nil {
		c.JSON(http.StatusOK, gin.H{
			"success": false,
			"message": err.Error(),
		})
		return
	}
	common.DeleteKey(email, common.PasswordResetPurpose)
	c.Redirect(http.StatusSeeOther, "/")
	return
}
