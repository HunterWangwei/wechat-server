package model

import (
	"strings"
	"time"
	"wechat-server/common"
)

const (
	maxAuditBodyLen   = 8192
	maxAuditLogRows   = 10000
	auditPruneBatch   = 1000
)

type WeChatAuditLog struct {
	Id             int    `json:"id" gorm:"primaryKey;autoIncrement"`
	CreatedAt      int64  `json:"created_at" gorm:"index"`
	Method         string `json:"method" gorm:"type:varchar(16)"`
	Path           string `json:"path" gorm:"type:varchar(128)"`
	ClientIP       string `json:"client_ip" gorm:"type:varchar(64);index"`
	UserAgent      string `json:"user_agent" gorm:"type:varchar(512)"`
	QueryParams    string `json:"query_params" gorm:"type:text"`
	EncryptMode    string `json:"encrypt_mode" gorm:"type:varchar(16)"`
	SignatureValid bool   `json:"signature_valid" gorm:"index"`
	ToUserName     string `json:"to_user_name" gorm:"type:varchar(128)"`
	FromUserName   string `json:"from_user_name" gorm:"type:varchar(128);index"`
	MsgType        string `json:"msg_type" gorm:"type:varchar(32)"`
	Event          string `json:"event" gorm:"type:varchar(64)"`
	EventKey       string `json:"event_key" gorm:"type:varchar(128)"`
	MsgId          int64  `json:"msg_id"`
	Content        string `json:"content" gorm:"type:text"`
	RawBody        string `json:"raw_body" gorm:"type:text"`
	DecryptedBody  string `json:"decrypted_body" gorm:"type:text"`
	Action         string `json:"action" gorm:"type:varchar(64);index"`
	HTTPStatus     int    `json:"http_status"`
	CodeIssued     bool   `json:"code_issued"`
	Detail         string `json:"detail" gorm:"type:text"`
}

type WeChatAuditLogFilter struct {
	Keyword        string
	Action         string
	SignatureValid string // "", "true", "false"
	EncryptMode    string
}

func truncateAuditText(s string, maxLen int) string {
	if len(s) <= maxLen {
		return s
	}
	return s[:maxLen] + "...(truncated)"
}

func RecordWeChatAuditLog(entry *WeChatAuditLog) {
	if entry == nil {
		return
	}
	if entry.CreatedAt == 0 {
		entry.CreatedAt = time.Now().Unix()
	}
	entry.UserAgent = truncateAuditText(entry.UserAgent, 500)
	entry.RawBody = truncateAuditText(entry.RawBody, maxAuditBodyLen)
	entry.DecryptedBody = truncateAuditText(entry.DecryptedBody, maxAuditBodyLen)
	entry.Content = truncateAuditText(entry.Content, 1024)

	if DB == nil {
		return
	}
	if err := DB.Create(entry).Error; err != nil {
		common.SysError("failed to record wechat audit log: " + err.Error())
		return
	}
	// Periodically prune if table exceeds maxAuditLogRows
	if entry.Id%500 == 0 {
		var count int64
		if err := DB.Model(&WeChatAuditLog{}).Count(&count).Error; err == nil && count > maxAuditLogRows {
			var cutoff WeChatAuditLog
			if err := DB.Order("id desc").Offset(maxAuditLogRows - auditPruneBatch).First(&cutoff).Error; err == nil && cutoff.Id > 0 {
				_ = DB.Where("id < ?", cutoff.Id).Delete(&WeChatAuditLog{}).Error
			}
		}
	}
}

func QueryWeChatAuditLogs(filter WeChatAuditLogFilter, page int, pageSize int) ([]*WeChatAuditLog, int64, error) {
	if DB == nil {
		return []*WeChatAuditLog{}, 0, nil
	}
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 20
	}

	tx := DB.Model(&WeChatAuditLog{})
	if kw := strings.TrimSpace(filter.Keyword); kw != "" {
		like := "%" + kw + "%"
		tx = tx.Where(
			"from_user_name LIKE ? OR to_user_name LIKE ? OR client_ip LIKE ? OR detail LIKE ? OR content LIKE ?",
			like, like, like, like, like,
		)
	}
	if action := strings.TrimSpace(filter.Action); action != "" {
		tx = tx.Where("action = ?", action)
	}
	if filter.SignatureValid == "true" {
		tx = tx.Where("signature_valid = ?", true)
	} else if filter.SignatureValid == "false" {
		tx = tx.Where("signature_valid = ?", false)
	}
	if mode := strings.TrimSpace(filter.EncryptMode); mode != "" {
		tx = tx.Where("encrypt_mode = ?", mode)
	}

	var total int64
	if err := tx.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	var logs []*WeChatAuditLog
	err := tx.Order("id desc").Offset((page - 1) * pageSize).Limit(pageSize).Find(&logs).Error
	return logs, total, err
}

func ClearWeChatAuditLogs(olderThanDays int) (int64, error) {
	if DB == nil {
		return 0, nil
	}
	tx := DB.Model(&WeChatAuditLog{})
	if olderThanDays > 0 {
		cutoff := time.Now().AddDate(0, 0, -olderThanDays).Unix()
		res := tx.Where("created_at < ?", cutoff).Delete(&WeChatAuditLog{})
		return res.RowsAffected, res.Error
	}
	res := tx.Where("1 = 1").Delete(&WeChatAuditLog{})
	return res.RowsAffected, res.Error
}
