import { defineConfig } from 'vitepress'

const sections = [
  { text: '介绍', link: '/', pages: [
    ['Android 与 iOS 应用集成', 'intro/integration'],
    ['元素定位', 'intro/element'],
    ['MEU 的工作原理', 'intro/how-it-works']
  ] },
  { text: 'CLI', link: '/cli/', pages: [
    ['session', 'session/', [['connect', 'connect'], ['list', 'list'], ['close', 'close']]],
    ['drive', 'drive/', [['click', 'click'], ['long-press', 'long-press'], ['input', 'input'], ['scroll', 'scroll'], ['wait', 'wait']]], ['inspect', 'inspect/', [['ui', 'ui'], ['log', 'log'], ['method', 'method'], ['source', 'source']]],
    ['override', 'override/', [['method', 'method'], ['field', 'field'], ['source', 'source']]], ['exec', 'exec'], ['test', '/test/run']
  ] },
  { text: 'MCP', link: '/mcp/', pages: [
    ['配置客户端', 'setup'], ['使用已有会话', 'shared-session'],
    ['session', 'session'], ['drive', 'drive'], ['inspect', 'inspect'],
    ['override', 'override'], ['exec', 'exec']
  ] },
  { text: 'SDK', link: '/sdk/', pages: [
    ['drive', 'drive/', [['输入手势', 'input'], ['等待条件', 'wait']]],
    ['inspect', 'inspect/', [['界面', 'ui'], ['日志', 'log'], ['方法调用', 'method'], ['源码位置', 'source']]],
    ['override', 'override/', [['方法返回值', 'method'], ['字段与属性', 'field'], ['源码位置', 'source']]]
  ] },
  { text: 'Presets', link: '/presets/', pages: [
    ['创建项目函数', 'create'], ['调用项目函数', 'use']
  ] },
  { text: 'Test', link: '/test/', pages: [
    ['编写用例', 'write'], ['运行与重试', 'run']
  ] }
]

export default defineConfig({
  title: 'Mobile Easy Use',
  description: 'Android 与 iOS 应用的 MEU 使用指南',
  lang: 'zh-CN',
  base: '/mobile-easy-use/',
  themeConfig: {
    nav: sections.map(({ text, link }) => ({ text, link })),
    sidebar: sections.map(({ text, link, pages }) => ({
      text, link, collapsed: false,
      items: pages.map(([text, slug, children]) => ({
        text, link: slug.startsWith('/') ? slug : link + slug,
        ...(children && { collapsed: false, items: children.map(([text, page]) => ({ text, link: link + slug + page })) })
      }))
    })),
    search: { provider: 'local' },
    outline: { label: '本页目录' },
    socialLinks: [{ icon: 'github', link: 'https://github.com/agent-easy-use/mobile-easy-use' }]
  }
})
