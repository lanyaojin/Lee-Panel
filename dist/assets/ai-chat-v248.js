import{e as useMessage,q as NButton,I as NInput,p as NModal}from"./vendor-naive-c1e37516.js";import{d as _defineComponent,b as ref,$ as _toDisplayString,k as _openBlock,n as _createElementBlock,a3 as _createCommentVNode,a6 as _renderList,F as _Fragment,p as _createElementVNode,v as _normalizeClass,a7 as _withModifiers,a5 as _withKeys,x as _createVNode,G as _createTextVNode,y as _withCtx,m as _createBlock,ad as useI18n}from"./vendor-vue-4a718bae.js";import{aiChat as chatAI}from"./about-0b61eee5-v248.js";import{_ as de}from"./index-6a03a03b-v248.js";


const AiChatRaw = _defineComponent({
  props: {
    show: { type: Boolean, required: true }
  },
  emits: ["update:show"],
  setup(__props, { expose: __expose, emit: __emit }) {
  __expose();

const props = __props

const emit = __emit

const { t } = useI18n()
const ms = useMessage()

// 面板内 AI 对话：历史只放当前会话内存，不存数据库、不存 localStorage
const chatInput = ref('')
const chatMsgs = ref([])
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
    const res = await chatAI(history)
    const content = res?.data?.choices?.[0]?.message?.content
    if (res?.code === 0 && typeof content === 'string' && content.trim())
      chatMsgs.value.push({ role: 'assistant', content })
    else if (res?.code === 0)
      ms.error(t('apps.about.aiChatEmpty'))
    else
      ms.error(res?.msg || t('apps.about.aiChatFailed'))
  }
  catch (err) {
    ms.error(err?.message || t('apps.about.aiChatFailed'))
  }
  finally {
    chatSending.value = false
  }
}

function handleClearChat() {
  chatMsgs.value = []
}

const __returned__ = { props, emit, t, ms, chatInput, chatMsgs, chatSending, handleSendChat, handleClearChat, get NButton() { return NButton }, get NInput() { return NInput }, get NModal() { return NModal } }
Object.defineProperty(__returned__, '__isScriptSetup', { enumerable: false, value: true })
return __returned__
}

})

const _hoisted_1 = { class: "sp-chat-body" }
const _hoisted_2 = { class: "sp-chat-list" }
const _hoisted_3 = {
  key: 0,
  class: "sp-chat-empty"
}
const _hoisted_4 = { class: "sp-chat-role" }
const _hoisted_5 = { class: "sp-chat-text" }
const _hoisted_6 = {
  key: 1,
  class: "sp-chat-msg is-ai"
}
const _hoisted_7 = { class: "sp-chat-role" }
const _hoisted_8 = { class: "sp-chat-text" }
const _hoisted_9 = { class: "sp-chat-input-row" }
const _hoisted_10 = { class: "sp-chat-actions" }

function render(_ctx, _cache, $props, $setup, $data, $options) {
  return (_openBlock(), _createBlock($setup["NModal"], {
    show: $setup.props.show,
    preset: "card",
    "transform-origin": "center",
    size: "small",
    class: "sp-modal-card sp-chat-modal",
    title: _ctx.$t('apps.about.aiChatTitle'),
    style: {"width":"520px","max-width":"calc(100vw - 32px)"},
    "onUpdate:show": _cache[1] || (_cache[1] = (v) => $setup.emit('update:show', v))
  }, {
    footer: _withCtx(() => [
      _createElementVNode("div", _hoisted_10, [
        _createVNode($setup["NButton"], {
          size: "small",
          secondary: "",
          disabled: $setup.chatSending || $setup.chatMsgs.length === 0,
          onClick: $setup.handleClearChat
        }, {
          default: _withCtx(() => [
            _createTextVNode(_toDisplayString(_ctx.$t('apps.about.aiChatClear')), 1 /* TEXT */)
          ]),
          _: 1 /* STABLE */
        }, 8 /* PROPS */, ["disabled"]),
        _createVNode($setup["NButton"], {
          size: "small",
          type: "primary",
          loading: $setup.chatSending,
          disabled: $setup.chatSending || !$setup.chatInput.trim(),
          onClick: $setup.handleSendChat
        }, {
          default: _withCtx(() => [
            _createTextVNode(_toDisplayString(_ctx.$t('apps.about.aiChatSend')), 1 /* TEXT */)
          ]),
          _: 1 /* STABLE */
        }, 8 /* PROPS */, ["loading", "disabled"])
      ])
    ]),
    default: _withCtx(() => [
      _createElementVNode("div", _hoisted_1, [
        _createElementVNode("div", _hoisted_2, [
          ($setup.chatMsgs.length === 0)
            ? (_openBlock(), _createElementBlock("div", _hoisted_3, _toDisplayString(_ctx.$t('apps.about.aiChatEmptyHint')), 1 /* TEXT */))
            : _createCommentVNode("v-if", true),
          (_openBlock(true), _createElementBlock(_Fragment, null, _renderList($setup.chatMsgs, (msg, idx) => {
            return (_openBlock(), _createElementBlock("div", {
              key: idx,
              class: _normalizeClass(["sp-chat-msg", msg.role === 'user' ? 'is-user' : 'is-ai'])
            }, [
              _createElementVNode("div", _hoisted_4, _toDisplayString(msg.role === 'user' ? _ctx.$t('apps.about.aiChatYou') : _ctx.$t('apps.about.aiChatAssistant')), 1 /* TEXT */),
              _createElementVNode("div", _hoisted_5, _toDisplayString(msg.content), 1 /* TEXT */)
            ], 2 /* CLASS */))
          }), 128 /* KEYED_FRAGMENT */)),
          ($setup.chatSending)
            ? (_openBlock(), _createElementBlock("div", _hoisted_6, [
                _createElementVNode("div", _hoisted_7, _toDisplayString(_ctx.$t('apps.about.aiChatAssistant')), 1 /* TEXT */),
                _createElementVNode("div", _hoisted_8, _toDisplayString(_ctx.$t('apps.about.aiChatThinking')), 1 /* TEXT */)
              ]))
            : _createCommentVNode("v-if", true)
        ]),
        _createElementVNode("div", _hoisted_9, [
          _createVNode($setup["NInput"], {
            value: $setup.chatInput,
            "onUpdate:value": _cache[0] || (_cache[0] = $event => (($setup.chatInput) = $event)),
            type: "textarea",
            autosize: { minRows: 2, maxRows: 5 },
            placeholder: _ctx.$t('apps.about.aiChatPlaceholder'),
            disabled: $setup.chatSending,
            onKeydown: _withKeys(_withModifiers($setup.handleSendChat, ["exact","prevent"]), ["enter"])
          }, null, 8 /* PROPS */, ["value", "placeholder", "disabled", "onKeydown"])
        ])
      ])
    ]),
    _: 1 /* STABLE */
  }, 8 /* PROPS */, ["show", "title"]))
}
AiChatRaw.render = render;const AiChatScoped=de(AiChatRaw,[["__scopeId","data-v-8f0a4297"]]);export{AiChatScoped as AiChat,AiChatScoped as default};
