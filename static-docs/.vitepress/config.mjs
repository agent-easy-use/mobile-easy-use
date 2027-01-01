import { defineConfig } from 'vitepress'

function navigation(prefix = '') {
  const label = (en, zh) => prefix === '/zh' ? zh : en
  const sections = [
    { text: label('Introduction', '介绍'), link: '/', pages: [
      [label('Integrate MEU', '集成 MEU'), 'intro/integration', [
        [label('Android source integration', 'Android 源码集成'), '/intro/integration-android'],
        [label('iOS source integration', 'iOS 源码集成'), '/intro/integration-ios']
      ]],
      [label('Prepare a device', '准备调试设备'), 'intro/device'],
      [label('Locating elements', '元素定位'), 'intro/element'],
      [label('How MEU works', 'MEU 的工作原理'), 'intro/how-it-works']
    ] },
    { text: 'CLI', link: '/cli/', pages: [
      ['session', 'session/', [['connect', 'connect'], ['list', 'list'], ['close', 'close']]],
      ['drive', 'drive/', [['click', 'click'], ['long-press', 'long-press'], ['input', 'input'], ['scroll', 'scroll'], ['wait', 'wait']]],
      ['inspect', 'inspect/', [['ui', 'ui'], ['log', 'log'], ['method', 'method'], ['source', 'source']]],
      ['override', 'override/', [['method', 'method'], ['field', 'field'], ['source', 'source']]],
      ['exec', 'exec'], ['test', '/test/run']
    ] },
    { text: 'MCP', link: '/mcp/', pages: [
      [label('Configure a client', '配置客户端'), 'setup'], [label('Reuse a session', '使用已有会话'), 'shared-session'],
      ['session', 'session'], ['drive', 'drive'], ['inspect', 'inspect'],
      ['override', 'override'], ['exec', 'exec']
    ] },
    { text: 'SDK', link: '/sdk/', pages: [
      ['drive', 'drive/', [[label('Input gestures', '输入手势'), 'input'], [label('Wait for conditions', '等待条件'), 'wait']]],
      ['inspect', 'inspect/', [[label('User interface', '界面'), 'ui'], [label('Logs', '日志'), 'log'], [label('Method calls', '方法调用'), 'method'], [label('Source locations', '源码位置'), 'source']]],
      ['override', 'override/', [[label('Return values', '方法返回值'), 'method'], [label('Fields and properties', '字段与属性'), 'field'], [label('Source locations', '源码位置'), 'source']]]
    ] },
    { text: 'Presets', link: '/presets/', pages: [
      [label('Create a function', '创建项目函数'), 'create'], [label('Call a function', '调用项目函数'), 'use']
    ] },
    { text: 'Test', link: '/test/', pages: [
      [label('Write tests', '编写用例'), 'write'], [label('Run and retry', '运行与重试'), 'run']
    ] }
  ]

  function items(base, pages) {
    return pages.map(([text, slug, children]) => {
      const link = slug.startsWith('/') ? prefix + slug : base + slug
      return { text, link, ...(children && { collapsed: false, items: items(link, children) }) }
    })
  }

  return {
    nav: sections.map(({ text, link }) => ({ text, link: prefix + link })),
    sidebar: sections.map(({ text, link, pages }) => ({
      text, link: prefix + link, collapsed: false, items: items(prefix + link, pages)
    })).concat({
      text: label('Troubleshooting', '故障排查'),
      items: items(prefix + '/', [[label('iOS source debugging', 'iOS 源码调试'), 'troubleshooting/ios-source']])
    })
  }
}

const searchTranslations = {
  button: { buttonText: '搜索', buttonAriaLabel: '搜索文档' },
  modal: {
    displayDetails: '显示详情', resetButtonTitle: '清空搜索', backButtonTitle: '返回',
    noResultsText: '未找到相关结果',
    footer: { selectText: '选择', navigateText: '切换', closeText: '关闭' }
  }
}

export default defineConfig({
  title: 'Mobile Easy Use',
  base: '/mobile-easy-use/',
  lang: 'en-US',
  description: 'MEU documentation for Android and iOS apps',
  locales: {
    root: { label: 'English', themeConfig: navigation() },
    zh: {
      label: '简体中文',
      lang: 'zh-CN',
      description: 'Android 与 iOS 应用的 MEU 使用指南',
      themeConfig: {
        ...navigation('/zh'),
        outline: { label: '本页目录' },
        docFooter: { prev: '上一页', next: '下一页' },
        sidebarMenuLabel: '菜单',
        returnToTopLabel: '返回顶部',
        langMenuLabel: '切换语言',
        darkModeSwitchLabel: '外观',
        lightModeSwitchTitle: '切换到浅色模式',
        darkModeSwitchTitle: '切换到深色模式',
        skipToContentLabel: '跳到正文'
      }
    }
  },
  themeConfig: {
    search: {
      provider: 'local',
      options: { locales: { zh: { translations: searchTranslations } } }
    },
    socialLinks: [{ icon: 'github', link: 'https://github.com/agent-easy-use/mobile-easy-use' }]
  }
})
