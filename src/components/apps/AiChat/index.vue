<script setup lang="ts">
import { ref } from 'vue'
import { NButton, NInput, NModal, useMessage } from 'naive-ui'
import { useI18n } from 'vue-i18n'
import type { AIChatMessage } from '@/api/system/about'
import { chatAI } from '@/api/system/about'

const props = defineProps<{
  show: boolean
}>()

const emit = defineEmits<{
  (e: 'update:show', value: boolean): void
}>()

const { t } = useI18n()
const ms = useMessage()

// 面板内 AI 对话：历史只放当前会话内存，不存数据库、不存 localStorage
const chatInput = ref('')
const chatMsgs = ref<AIChatMessage[]>([])
const chatSending = ref(false)

async function handleSendChat() {
  const text = chatInput.value.trim()
  if (!text || chatSending.value)
    return
  chatInput.value = ''
  chatMsgs.value.push({ role: 'user', content: text })
  if (chatMsgs.value.length > 40)
    chatMsgs.value.splice(0, chatMsgs.value.length - 40)
  chatSending.value = true
  try {
    const history = chatMsgs.value.slice(-20).map(m => ({ role: m.role, content: m.content }))
    const res: any = await chatAI(history)
    const content = res?.data?.choices?.[0]?.message?.content
    if (res?.code === 0 && typeof content === 'string' && content.trim())
      chatMsgs.value.push({ role: 'assistant', content })
    else if (res?.code === 0)
      ms.error(t('apps.about.aiChatEmpty'))
    else
      ms.error(res?.msg || t('apps.about.aiChatFailed'))
  }
  catch (err: any) {
    ms.error(err?.message || t('apps.about.aiChatFailed'))
  }
  finally {
    chatSending.value = false
  }
}

function handleClearChat() {
  chatMsgs.value = []
}
</script>

<template>
  <NModal
    :show="props.show"
    preset="card"
    transform-origin="center"
    size="small"
    class="sp-modal-card sp-chat-modal"
    :title="$t('apps.about.aiChatTitle')"
    style="width: 520px; max-width: calc(100vw - 32px);"
    @update:show="(v: boolean) => emit('update:show', v)"
  >
    <div class="sp-chat-body">
      <div class="sp-chat-list">
        <div v-if="chatMsgs.length === 0" class="sp-chat-empty">
          {{ $t('apps.about.aiChatEmptyHint') }}
        </div>
        <div
          v-for="(msg, idx) in chatMsgs"
          :key="idx"
          class="sp-chat-msg"
          :class="msg.role === 'user' ? 'is-user' : 'is-ai'"
        >
          <div class="sp-chat-role">
            {{ msg.role === 'user' ? $t('apps.about.aiChatYou') : $t('apps.about.aiChatAssistant') }}
          </div>
          <div class="sp-chat-text">
            {{ msg.content }}
          </div>
        </div>
        <div v-if="chatSending" class="sp-chat-msg is-ai">
          <div class="sp-chat-role">
            {{ $t('apps.about.aiChatAssistant') }}
          </div>
          <div class="sp-chat-text">
            {{ $t('apps.about.aiChatThinking') }}
          </div>
        </div>
      </div>
      <div class="sp-chat-input-row">
        <NInput
          v-model:value="chatInput"
          type="textarea"
          :autosize="{ minRows: 2, maxRows: 5 }"
          :placeholder="$t('apps.about.aiChatPlaceholder')"
          :disabled="chatSending"
          @keydown.enter.exact.prevent="handleSendChat"
        />
      </div>
    </div>
    <template #footer>
      <div class="sp-chat-actions">
        <NButton
          size="small"
          secondary
          :disabled="chatSending || chatMsgs.length === 0"
          @click="handleClearChat"
        >
          {{ $t('apps.about.aiChatClear') }}
        </NButton>
        <NButton
          size="small"
          type="primary"
          :loading="chatSending"
          :disabled="chatSending || !chatInput.trim()"
          @click="handleSendChat"
        >
          {{ $t('apps.about.aiChatSend') }}
        </NButton>
      </div>
    </template>
  </NModal>
</template>

<style scoped>
.sp-chat-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
  text-align: left;
}

.sp-chat-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-height: 320px;
  overflow-y: auto;
  padding: 4px 2px;
}

.sp-chat-empty {
  font-size: 12.5px;
  color: var(--sp-ink-muted);
  text-align: center;
  padding: 18px 0;
}

.sp-chat-msg {
  display: flex;
  flex-direction: column;
  gap: 3px;
  max-width: 92%;
  padding: 8px 11px;
  border-radius: var(--sp-ui-radius-sm);
  font-size: 13px;
  line-height: 1.55;
  word-break: break-word;
  white-space: pre-wrap;
}

.sp-chat-msg.is-user {
  align-self: flex-end;
  background-color: var(--sp-accent-tint);
  color: var(--sp-ink);
}

.sp-chat-msg.is-ai {
  align-self: flex-start;
  background-color: var(--sp-subtle);
  border: 1px solid var(--sp-border);
  color: var(--sp-ink-secondary);
}

.sp-chat-role {
  font-size: 11px;
  font-weight: 600;
  color: var(--sp-ink-muted);
}

.sp-chat-input-row {
  display: flex;
}

.sp-chat-input {
  width: 100%;
  box-sizing: border-box;
  padding: 8px 10px;
  border-radius: var(--sp-ui-radius-sm);
  border: 1px solid var(--sp-border);
  background-color: var(--sp-surface);
  color: var(--sp-ink);
  font-size: 13px;
  line-height: 1.5;
  resize: vertical;
  font-family: inherit;
}
</style>
