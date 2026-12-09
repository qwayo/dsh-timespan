import { readFile } from 'node:fs/promises'
import vm from 'node:vm'

// 轻量 React 替身：只记录元素树，并为组件测试提供最小的状态/引用 hook 运行环境。
export function createTestReact() {
  let cursor = 0
  const hooks = []
  const effects = []
  let nextId = 0
  return {
    createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }),
    useState(initial) {
      const index = cursor++
      if (!(index in hooks)) hooks[index] = typeof initial === 'function' ? initial() : initial
      return [hooks[index], (next) => {
        hooks[index] = typeof next === 'function' ? next(hooks[index]) : next
      }]
    },
    useEffect(effect, deps) {
      const index = cursor++
      const previous = hooks[index]
      if (deps && previous?.deps?.length === deps.length && deps.every((value, i) => Object.is(value, previous.deps[i]))) return
      effects.push(() => {
        previous?.cleanup?.()
        hooks[index] = { deps, cleanup: effect() }
      })
    },
    // 绘制时序由真实浏览器逐帧验证；此替身只驱动 hook 状态与清理。
    useLayoutEffect(effect, deps) { this.useEffect(effect, deps) },
    flushEffects() {
      for (const effect of effects.splice(0)) effect()
    },
    unmount() {
      for (const hook of hooks) hook?.cleanup?.()
      hooks.length = 0
      effects.length = 0
      cursor = 0
    },
    useId() {
      const index = cursor++
      if (!(index in hooks)) hooks[index] = 'test-id-' + ++nextId
      return hooks[index]
    },
    useRef(initial) {
      const index = cursor++
      if (!(index in hooks)) hooks[index] = { current: initial }
      return hooks[index]
    },
    render(component, props) {
      cursor = 0
      effects.length = 0
      const tree = component(props)
      cursor = 0
      return tree
    },
  }
}

/**
 * 直接装载 client.model.js 的纯视图模型。
 * 这是 DSH 的按需模块，不是 ESM：测试仍用 node:vm 运行源码，但不再穿过主 chunk。
 */
export async function loadClientModel() {
  const source = await readFile(new URL('../../client.model.js', import.meta.url), 'utf8')
  let model
  const window = {
    __ModuleLoader__: {
      load({ factory }) {
        model = factory(() => {
          throw new Error('client.model.js 不应依赖 React 或其它模块')
        })
      },
    },
  }
  vm.runInNewContext(source, { window }, { filename: 'client.model.js' })
  return model
}

/**
 * 通过插件原有装载入口运行实际客户端函数，使用轻量节点记录渲染结果。
 * windowExtras 只用于给隔离上下文补 localStorage / matchMedia 等浏览器表面。
 *
 * 纯视图模型从 client.model.js 直接装载，再交给主 chunk 的显式测试出口安装；
 * 组件与 hook 从插件对象的 __test 取用，不再改源码注入内部函数。
 */
export async function loadClientFunctions(windowExtras = {}, globals = {}) {
  const modelSource = await readFile(new URL('../../client.model.js', import.meta.url), 'utf8')
  const clientSource = await readFile(new URL('../../client.js', import.meta.url), 'utf8')
  const React = createTestReact()
  let plugin
  let model
  const window = {
    __ModuleLoader__: {
      load(registration) {
        const exported = registration.factory((specifier) => {
          if (specifier === 'react') return React
          throw new Error(`测试装载器不认识模块：${specifier}`)
        })
        if (registration.chunk === 'client.model.js') model = exported
        else plugin = exported
      },
    },
    ...windowExtras,
  }
  const context = vm.createContext({
    window,
    setInterval,
    clearInterval,
    crypto: { randomUUID: () => 'test-client' },
    ...globals,
  })
  vm.runInContext(modelSource, context, { filename: 'client.model.js' })
  vm.runInContext(clientSource, context, { filename: 'client.js' })
  plugin.__test.installModel(model)
  return { ...plugin.__test, ...model, React }
}
