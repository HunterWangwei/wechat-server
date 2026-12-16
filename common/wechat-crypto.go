package common

import (
	"bytes"
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"crypto/sha1"
	"crypto/subtle"
	"encoding/base64"
	"encoding/binary"
	"encoding/hex"
	"encoding/xml"
	"errors"
	"fmt"
	"sort"
	"strings"
)

const weChatPKCS7BlockSize = 32

type WeChatEncryptedRequest struct {
	XMLName    xml.Name `xml:"xml"`
	ToUserName string   `xml:"ToUserName"`
	Encrypt    string   `xml:"Encrypt"`
}

type WeChatEncryptedResponse struct {
	XMLName      xml.Name `xml:"xml"`
	Encrypt      string   `xml:"Encrypt"`
	MsgSignature string   `xml:"MsgSignature"`
	TimeStamp    string   `xml:"TimeStamp"`
	Nonce        string   `xml:"Nonce"`
}

func ComputeWeChatMsgSignature(token, timestamp, nonce, encrypt string) string {
	arr := []string{token, timestamp, nonce, encrypt}
	sort.Strings(arr)
	hash := sha1.Sum([]byte(strings.Join(arr, "")))
	return hex.EncodeToString(hash[:])
}

func VerifyWeChatMsgSignature(token, msgSignature, timestamp, nonce, encrypt string) bool {
	token = strings.TrimSpace(token)
	msgSignature = strings.ToLower(strings.TrimSpace(msgSignature))
	if token == "" || msgSignature == "" || timestamp == "" || nonce == "" || encrypt == "" {
		return false
	}
	expected := ComputeWeChatMsgSignature(token, timestamp, nonce, encrypt)
	return subtle.ConstantTimeCompare([]byte(msgSignature), []byte(expected)) == 1
}

func decodeWeChatAESKey(encodingAESKey string) ([]byte, error) {
	encodingAESKey = strings.TrimSpace(encodingAESKey)
	if len(encodingAESKey) != 43 {
		return nil, errors.New("EncodingAESKey must be 43 characters")
	}
	aesKey, err := base64.StdEncoding.DecodeString(encodingAESKey + "=")
	if err != nil {
		return nil, fmt.Errorf("invalid EncodingAESKey base64: %w", err)
	}
	if len(aesKey) != 32 {
		return nil, errors.New("decoded AES key must be 32 bytes")
	}
	return aesKey, nil
}

func pkcs7Pad(data []byte, blockSize int) []byte {
	padLen := blockSize - (len(data) % blockSize)
	if padLen == 0 {
		padLen = blockSize
	}
	padding := bytes.Repeat([]byte{byte(padLen)}, padLen)
	return append(data, padding...)
}

func pkcs7Unpad(data []byte, blockSize int) ([]byte, error) {
	if len(data) == 0 {
		return nil, errors.New("empty decrypted payload")
	}
	padLen := int(data[len(data)-1])
	if padLen < 1 || padLen > blockSize || padLen > len(data) {
		return nil, errors.New("invalid PKCS#7 padding length")
	}
	for i := len(data) - padLen; i < len(data); i++ {
		if int(data[i]) != padLen {
			return nil, errors.New("invalid PKCS#7 padding bytes")
		}
	}
	return data[:len(data)-padLen], nil
}

func DecryptWeChatMessage(encodingAESKey, expectedAppID, encryptedBase64 string) ([]byte, error) {
	aesKey, err := decodeWeChatAESKey(encodingAESKey)
	if err != nil {
		return nil, err
	}
	cipherData, err := base64.StdEncoding.DecodeString(strings.TrimSpace(encryptedBase64))
	if err != nil {
		return nil, fmt.Errorf("invalid encrypted payload base64: %w", err)
	}
	if len(cipherData) < aes.BlockSize || len(cipherData)%aes.BlockSize != 0 {
		return nil, errors.New("invalid ciphertext block length")
	}

	block, err := aes.NewCipher(aesKey)
	if err != nil {
		return nil, err
	}
	plain := make([]byte, len(cipherData))
	mode := cipher.NewCBCDecrypter(block, aesKey[:aes.BlockSize])
	mode.CryptBlocks(plain, cipherData)

	unpadded, err := pkcs7Unpad(plain, weChatPKCS7BlockSize)
	if err != nil {
		return nil, err
	}
	if len(unpadded) < 20 {
		return nil, errors.New("decrypted payload too short")
	}
	msgLen := binary.BigEndian.Uint32(unpadded[16:20])
	if int(20+msgLen) > len(unpadded) {
		return nil, errors.New("invalid embedded message length")
	}
	msg := unpadded[20 : 20+msgLen]
	receivedAppID := string(unpadded[20+msgLen:])
	expectedAppID = strings.TrimSpace(expectedAppID)
	if expectedAppID != "" && receivedAppID != expectedAppID {
		return nil, fmt.Errorf("AppID mismatch: got %q", receivedAppID)
	}
	return msg, nil
}

func EncryptWeChatMessage(encodingAESKey, appID string, plainXML []byte) (string, error) {
	aesKey, err := decodeWeChatAESKey(encodingAESKey)
	if err != nil {
		return "", err
	}
	randomPrefix := make([]byte, 16)
	if _, err := rand.Read(randomPrefix); err != nil {
		return "", err
	}
	lenBuf := make([]byte, 4)
	binary.BigEndian.PutUint32(lenBuf, uint32(len(plainXML)))

	var buf bytes.Buffer
	buf.Write(randomPrefix)
	buf.Write(lenBuf)
	buf.Write(plainXML)
	buf.WriteString(strings.TrimSpace(appID))

	padded := pkcs7Pad(buf.Bytes(), weChatPKCS7BlockSize)
	block, err := aes.NewCipher(aesKey)
	if err != nil {
		return "", err
	}
	cipherData := make([]byte, len(padded))
	mode := cipher.NewCBCEncrypter(block, aesKey[:aes.BlockSize])
	mode.CryptBlocks(cipherData, padded)

	return base64.StdEncoding.EncodeToString(cipherData), nil
}
