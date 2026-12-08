package system

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"

	"sun-panel/api/api_v1/common/apiReturn"
	"sun-panel/global"

	"github.com/gin-gonic/gin"
)

// Lee-Panel 天翼 AI 服务端代理（替代原 OPENDOOR 外链）。
//
// 设计要点：
//   - 模型固定为天翼 Xing4.1-Preview（OpenAI 兼容接口），Base URL 固定为
//     https://api-maas.teleai.com.cn/v1，禁止客户端指定任意上游地址（防 SSRF）。
//   - API Key 只从服务端环境变量 TELEAI_API_KEY 读取，绝不进仓库、前端、
//     配置文件或日志；未配置时接口直接报错，不提供任何 Key 填入口。
//   - 仅管理员可调用（路由层 LoginInterceptor + AdminInterceptor）。
//   - 上游超时 120 秒（思考模型出词慢）；请求体上限 64KB；只转发非流式
//     chat completions（stream 强制为 false）。

const (
	defaultTeleAIBaseURL = "https://api-maas.teleai.com.cn/v1"
	defaultTeleAIModel   = "Xing4.1-Preview"
	teleAIContextWindow  = 1024000
	teleAIMaxOutput      = 128000
	teleAIHTTPTimeout    = 120 * time.Second
	teleAIMaxRequestBody = 64 * 1024
)

func teleAIEnvOr(key, fallback string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return fallback
}

func teleAIBaseURL() string {
	return strings.TrimSuffix(teleAIEnvOr("TELEAI_BASE_URL", defaultTeleAIBaseURL), "/")
}

func teleAIModel() string {
	return teleAIEnvOr("TELEAI_MODEL", defaultTeleAIModel)
}

func teleAIAPIKey() string {
	return strings.TrimSpace(os.Getenv("TELEAI_API_KEY"))
}

// AIStatus 返回天翼 AI 配置状态（不含 Key，Key 是否配置只返回布尔值）。
type AIStatus struct {
	Configured    bool   `json:"configured"`
	BaseURL       string `json:"baseUrl"`
	Model         string `json:"model"`
	ContextWindow int    `json:"contextWindow"`
	MaxOutput     int    `json:"maxOutput"`
}

func (a *About) GetAIStatus(c *gin.Context) {
	apiReturn.SuccessData(c, AIStatus{
		Configured:    teleAIAPIKey() != "",
		BaseURL:       teleAIBaseURL(),
		Model:         teleAIModel(),
		ContextWindow: teleAIContextWindow,
		MaxOutput:     teleAIMaxOutput,
	})
}

type aiChatMessage struct {
	Role    string `json:"role" binding:"required"`
	Content string `json:"content" binding:"required"`
}

type aiChatRequest struct {
	Messages    []aiChatMessage `json:"messages" binding:"required,min=1,max=50"`
	Temperature *float64        `json:"temperature"`
	MaxTokens   *int            `json:"max_tokens"`
}

// AIChat 将 OpenAI 兼容的 chat completions 请求转发给天翼 Xing4.1-Preview。
// 只接受 {messages, temperature?, max_tokens?}，其余字段一律忽略，不透传。
func (a *About) AIChat(c *gin.Context) {
	apiKey := teleAIAPIKey()
	if apiKey == "" {
		apiReturn.Error(c, "天翼 AI 未配置：请在服务端设置环境变量 TELEAI_API_KEY 后重启")
		return
	}

	var req aiChatRequest
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, teleAIMaxRequestBody)
	if err := c.ShouldBindJSON(&req); err != nil {
		apiReturn.ErrorParamFomat(c, "请求格式错误：messages 为必填数组")
		return
	}
	for _, m := range req.Messages {
		if m.Role != "system" && m.Role != "user" && m.Role != "assistant" {
			apiReturn.ErrorParamFomat(c, "消息 role 只允许 system / user / assistant")
			return
		}
		if len(m.Content) > 20000 {
			apiReturn.ErrorParamFomat(c, "单条消息内容过长（上限 20000 字符）")
			return
		}
	}

	upstreamBody, err := json.Marshal(map[string]interface{}{
		"model":       teleAIModel(),
		"messages":    req.Messages,
		"temperature": reqTemperature(req.Temperature),
		"max_tokens":  reqMaxTokens(req.MaxTokens),
		"stream":      false,
	})
	if err != nil {
		apiReturn.Error(c, "构造上游请求失败")
		return
	}

	baseURL := teleAIBaseURL()
	if u, err := url.Parse(baseURL); err != nil || u.Scheme != "https" || u.Host != "api-maas.teleai.com.cn" {
		// TELEAI_BASE_URL 被改成非天翼地址时拒绝，避免 Key 被发往任意上游。
		apiReturn.Error(c, "TELEAI_BASE_URL 非法：只允许 https://api-maas.teleai.com.cn")
		return
	}

	ctx, cancel := context.WithTimeout(c.Request.Context(), teleAIHTTPTimeout)
	defer cancel()
	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, baseURL+"/chat/completions", bytes.NewReader(upstreamBody))
	if err != nil {
		apiReturn.Error(c, "构造上游请求失败")
		return
	}
	httpReq.Header.Set("Content-Type", "application/json")
	httpReq.Header.Set("Authorization", "Bearer "+apiKey)
	httpReq.Header.Set("User-Agent", "Lee-Panel-TeleAI/1.0")

	client := &http.Client{Timeout: teleAIHTTPTimeout}
	resp, err := client.Do(httpReq)
	if err != nil {
		if global.Logger != nil {
			global.Logger.Warnf("TeleAI chat failed: %v", err)
		}
		apiReturn.Error(c, "天翼 AI 请求失败（网络或上游不可达），请稍后重试")
		return
	}
	defer resp.Body.Close()
	body, err := io.ReadAll(io.LimitReader(resp.Body, 4*1024*1024))
	if err != nil {
		apiReturn.Error(c, "读取天翼 AI 响应失败")
		return
	}
	if resp.StatusCode != http.StatusOK {
		if global.Logger != nil {
			global.Logger.Warnf("TeleAI chat upstream status=%d", resp.StatusCode)
		}
		apiReturn.Error(c, fmt.Sprintf("天翼 AI 返回错误（HTTP %d），请检查 Key 与额度", resp.StatusCode))
		return
	}
	var payload interface{}
	if err := json.Unmarshal(body, &payload); err != nil {
		apiReturn.Error(c, "天翼 AI 响应解析失败")
		return
	}
	apiReturn.SuccessData(c, payload)
}

func reqTemperature(t *float64) float64 {
	if t == nil {
		return 0.7
	}
	if *t < 0 {
		return 0
	}
	if *t > 2 {
		return 2
	}
	return *t
}

func reqMaxTokens(m *int) int {
	if m == nil {
		return 4096
	}
	if *m < 1 {
		return 1
	}
	if *m > teleAIMaxOutput {
		return teleAIMaxOutput
	}
	return *m
}
