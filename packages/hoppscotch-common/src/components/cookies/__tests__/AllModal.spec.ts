/* eslint-disable vue/one-component-per-file */
import { afterEach, describe, expect, it, vi } from "vitest"
import { TestContainer } from "dioc/testing"
import { diocPlugin } from "dioc/vue"
import { createApp, defineComponent, h, nextTick, ref, type App } from "vue"

vi.mock("@composables/i18n", () => ({ useI18n: () => (key: string) => key }))
vi.mock("@composables/theming", () => ({
  useColorMode: () => ({ value: "light" }),
}))
vi.mock("@composables/toast", () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn() }),
}))

import AllModal from "~/components/cookies/AllModal.vue"
import { CookieJarService } from "~/services/cookie-jar.service"
import { KernelInterceptorService } from "~/services/kernel-interceptor.service"

const Empty = defineComponent({ render: () => null })

const Button = defineComponent({
  props: {
    label: { type: String, default: "" },
    title: { type: String, default: "" },
  },
  emits: ["click"],
  setup:
    (props, { emit }) =>
    () =>
      h(
        "button",
        { onClick: () => emit("click") },
        props.label || props.title || ""
      ),
})

const Modal = defineComponent({
  setup:
    (_, { slots }) =>
    () =>
      h("div", [slots.body?.(), slots.footer?.()]),
})

const Input = defineComponent({
  props: { modelValue: { type: String, default: "" } },
  emits: ["update:modelValue"],
  setup:
    (props, { emit }) =>
    () =>
      h("input", {
        value: props.modelValue,
        onInput: (event: Event) =>
          emit("update:modelValue", (event.target as HTMLInputElement).value),
      }),
})

const Placeholder = defineComponent({
  props: { text: { type: String, default: "" } },
  setup: (props) => () => h("p", props.text),
})

// The real editor is a codemirror modal; this one just hands back the
// raw cookie string a user would have typed.
const EditCookie = defineComponent({
  props: {
    show: { type: Boolean, default: false },
    entry: { type: Object, default: null },
  },
  emits: ["save-cookie", "hide-modal"],
  watch: {
    show(show: boolean) {
      if (show) this.$emit("save-cookie", "PHPSESSID=test123")
    },
  },
  render: () => null,
})

const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

describe("cookies modal", () => {
  let app: App | null = null
  let el: HTMLElement | null = null

  afterEach(() => {
    app?.unmount()
    el?.remove()
    app = null
    el = null
  })

  it("keeps the name of a pasted name=value cookie", async () => {
    const container = new TestContainer()
    const upsertCookies = vi.fn(async () => {})
    container.bindMock(CookieJarService, {
      cookieJar: ref(new Map([["example.com", []]])) as any,
      whenReady: async () => {},
      canonStoreDomain: (domain: string) => domain.toLowerCase(),
      upsertCookies: upsertCookies as any,
      deleteCookies: vi.fn(async () => {}) as any,
    })
    container.bindMock(KernelInterceptorService, {
      current: ref({
        capabilities: { advanced: new Set(["cookies"]) },
      }) as any,
    })

    el = document.body.appendChild(document.createElement("div"))
    app = createApp(AllModal, { show: true })
    app.use(diocPlugin, { container })
    app.directive("tippy", {})
    app.directive("focus", {})
    const components = {
      HoppSmartModal: Modal,
      HoppSmartInput: Input,
      HoppSmartPlaceholder: Placeholder,
      HoppButtonPrimary: Button,
      HoppButtonSecondary: Button,
      AppKernelInterceptor: Empty,
      CookiesEditCookie: EditCookie,
    }
    for (const [name, component] of Object.entries(components))
      app.component(name, component)
    app.mount(el)
    await nextTick()

    const buttons = () => [...el!.querySelectorAll("button")]
    buttons()
      .find((button) => button.textContent === "add.new")!
      .click()
    await nextTick()

    buttons()
      .find((button) => button.textContent === "action.save")!
      .click()
    await flush()

    expect(upsertCookies).toHaveBeenCalledTimes(1)
    const cookies = upsertCookies.mock.calls[0][0] as any[]
    expect(cookies).toHaveLength(1)
    expect(cookies[0]).toMatchObject({
      name: "PHPSESSID",
      value: "test123",
      domain: "example.com",
    })
  })
})
