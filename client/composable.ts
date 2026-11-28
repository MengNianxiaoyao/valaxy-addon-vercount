import { onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { isClient } from '@vueuse/core'
import type { Page, Site } from '../types'
import type { Oneline } from '../helpers/oneline'
import { useAddonVercountConfig } from './options'

export function useAddonVercount() {
  const vercountOptions = useAddonVercountConfig()
  const { placeholder, api, baseUrl, online } = vercountOptions.value

  const page = ref<Page>({ pv: placeholder, uv: placeholder, online: placeholder })
  const site = ref<Site>({ pv: placeholder, uv: placeholder, online: placeholder })

  if (!isClient)
    return { page, site }

  const route = useRoute()

  const defaultUrl = 'https://events.vercount.one/api/v2/log?jsonpCallback=VisitorCountCallback'
  const cnUrl = 'https://cn.vercount.one/api/v2/log?jsonpCallback=VisitorCountCallback'

  const url = api === 'cn' ? cnUrl : api || defaultUrl

  let pageOnelineInstance: Oneline | undefined
  let siteOnelineInstance: Oneline | undefined
  let disposed = false

  const pageUrl = () => (baseUrl ?? window.location.origin) + route.fullPath

  const fetchVisitorCount = () => {
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json'},
      body: JSON.stringify({ url: pageUrl() }),
    })
      .then((response) => {
        if (!response.ok)
          throw new Error(`Network response was not ok.`)

        return response.json()
      })
      .then((response) => {
        const data = response.data
        page.value.pv = data.page_pv
        page.value.uv = data.page_uv

        site.value.pv = data.site_pv
        site.value.uv = data.site_uv
      }).catch ((error) => {
        console.error('Error fetching visitor count:', error)
      })
  }

  const removeOnelineListener = () => {
    pageOnelineInstance?.destroy()
    siteOnelineInstance?.destroy()
    pageOnelineInstance = undefined
    siteOnelineInstance = undefined
  }

  // PeerJS 只在开启 online 时才按需加载，不进入主 chunk
  const setupOnelineListener = async (href: string) => {
    const { Oneline } = await import('../helpers/oneline')

    if (disposed)
      return

    removeOnelineListener()

    pageOnelineInstance = new Oneline(href)
    pageOnelineInstance.on('OnelineUpdate', (e) => {
      page.value.online = e.detail.count
    })

    siteOnelineInstance = new Oneline(baseUrl ?? window.location.origin)
    siteOnelineInstance.on('OnelineUpdate', (e) => {
      site.value.online = e.detail.count
    })
  }

  const handleVisitorCountAndListener = () => {
    fetchVisitorCount()

    if (online)
      void setupOnelineListener(pageUrl())
  }

  onMounted(handleVisitorCountAndListener)

  watch(() => route.fullPath, handleVisitorCountAndListener)

  onUnmounted(() => {
    disposed = true
    removeOnelineListener()
  })

  return { page, site }
}
