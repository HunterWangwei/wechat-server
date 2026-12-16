package common

import (
	"context"
	"crypto/rand"
	"github.com/google/uuid"
	"math/big"
	"strconv"
	"strings"
	"sync"
	"time"
)

type verificationValue struct {
	code string
	time time.Time
}

const (
	EmailVerificationPurpose  = "v"
	PasswordResetPurpose      = "r"
	WeChatVerificationPurpose = "w"
	weChatCodeRedisPrefix     = "wechat:code:"
	weChatCooldownRedisPrefix = "wechat:cooldown:"
)

var verificationMutex sync.Mutex
var verificationMap map[string]verificationValue
var verificationMapMaxSize = 100
var VerificationValidMinutes = 3

var weChatCooldownMutex sync.Mutex
var weChatCooldownMap map[string]time.Time
var WeChatCodeCooldownSeconds = 30

func GenerateVerificationCode(length int) string {
	code := uuid.New().String()
	code = strings.Replace(code, "-", "", -1)
	if length == 0 {
		return code
	}
	return code[:length]
}

func cryptoRandInt(minVal, maxVal int64) int64 {
	if maxVal <= minVal {
		return minVal
	}
	diff := big.NewInt(maxVal - minVal + 1)
	n, err := rand.Int(rand.Reader, diff)
	if err != nil {
		return minVal
	}
	return minVal + n.Int64()
}

func hasWeChatCode(code string) bool {
	if RedisEnabled && RDB != nil {
		ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer cancel()
		exists, err := RDB.Exists(ctx, weChatCodeRedisPrefix+code).Result()
		if err == nil {
			return exists > 0
		}
	}
	verificationMutex.Lock()
	defer verificationMutex.Unlock()
	value, okay := verificationMap[WeChatVerificationPurpose+code]
	if !okay {
		return false
	}
	return int(time.Since(value.time).Seconds()) < VerificationValidMinutes*60
}

func GenerateAllNumberVerificationCode(length int) string {
	if length < 4 {
		length = 6
	}
	minVal := int64(1)
	for i := 1; i < length; i++ {
		minVal *= 10
	}
	maxVal := minVal*10 - 1
	for attempt := 0; attempt < 10; attempt++ {
		code := strconv.FormatInt(cryptoRandInt(minVal, maxVal), 10)
		if !hasWeChatCode(code) {
			return code
		}
	}
	SysError("repeated verification code detected, increasing length")
	return GenerateAllNumberVerificationCode(length + 1)
}

func AllowWeChatCodeRequest(openID string) bool {
	if WeChatCodeCooldownSeconds <= 0 || openID == "" {
		return true
	}
	cooldown := time.Duration(WeChatCodeCooldownSeconds) * time.Second
	if RedisEnabled && RDB != nil {
		ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer cancel()
		ok, err := RDB.SetNX(ctx, weChatCooldownRedisPrefix+openID, "1", cooldown).Result()
		if err == nil {
			return ok
		}
		SysError("redis cooldown error, falling back to memory: " + err.Error())
	}

	weChatCooldownMutex.Lock()
	defer weChatCooldownMutex.Unlock()
	now := time.Now()
	if last, exists := weChatCooldownMap[openID]; exists && now.Sub(last) < cooldown {
		return false
	}
	weChatCooldownMap[openID] = now
	if len(weChatCooldownMap) > 500 {
		for k, ts := range weChatCooldownMap {
			if now.Sub(ts) >= cooldown {
				delete(weChatCooldownMap, k)
			}
		}
	}
	return true
}

func ResetWeChatCodeCooldownForTest() {
	weChatCooldownMutex.Lock()
	weChatCooldownMap = make(map[string]time.Time)
	weChatCooldownMutex.Unlock()
}

func RegisterWeChatCodeAndID(code string, id string) {
	if RedisEnabled && RDB != nil {
		ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer cancel()
		ttl := time.Duration(VerificationValidMinutes) * time.Minute
		if err := RDB.Set(ctx, weChatCodeRedisPrefix+code, id, ttl).Err(); err == nil {
			return
		} else {
			SysError("redis set wechat code failed, falling back to memory: " + err.Error())
		}
	}
	RegisterVerificationCodeWithKey(code, id, WeChatVerificationPurpose)
}

func GetWeChatIDByCode(code string) string {
	if RedisEnabled && RDB != nil {
		ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer cancel()
		key := weChatCodeRedisPrefix + code
		val, err := RDB.Get(ctx, key).Result()
		if err == nil {
			_ = RDB.Del(ctx, key).Err()
			return val
		}
	}
	verificationMutex.Lock()
	defer verificationMutex.Unlock()
	value, okay := verificationMap[WeChatVerificationPurpose+code]
	if okay {
		delete(verificationMap, WeChatVerificationPurpose+code)
	}
	now := time.Now()
	if !okay || int(now.Sub(value.time).Seconds()) >= VerificationValidMinutes*60 {
		return ""
	}
	return value.code
}

func RegisterVerificationCodeWithKey(key string, code string, purpose string) {
	verificationMutex.Lock()
	defer verificationMutex.Unlock()
	verificationMap[purpose+key] = verificationValue{
		code: code,
		time: time.Now(),
	}
	if len(verificationMap) > verificationMapMaxSize {
		removeExpiredPairs()
	}
}

func VerifyCodeWithKey(key string, code string, purpose string) bool {
	verificationMutex.Lock()
	defer verificationMutex.Unlock()
	value, okay := verificationMap[purpose+key]
	now := time.Now()
	if okay {
		delete(verificationMap, purpose+key)
	}
	if !okay || int(now.Sub(value.time).Seconds()) >= VerificationValidMinutes*60 {
		return false
	}
	return code == value.code
}

func DeleteKey(key string, purpose string) {
	verificationMutex.Lock()
	defer verificationMutex.Unlock()
	delete(verificationMap, purpose+key)
}

// no lock inside!
func removeExpiredPairs() {
	now := time.Now()
	for key := range verificationMap {
		if int(now.Sub(verificationMap[key].time).Seconds()) >= VerificationValidMinutes*60 {
			delete(verificationMap, key)
		}
	}
}

func init() {
	verificationMutex.Lock()
	verificationMap = make(map[string]verificationValue)
	verificationMutex.Unlock()

	weChatCooldownMutex.Lock()
	weChatCooldownMap = make(map[string]time.Time)
	weChatCooldownMutex.Unlock()
}
