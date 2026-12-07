export default defineNuxtPlugin(() => {
  const { markFailed, markLoaded } = useImageServiceStatus()

  function imageUrl(target: EventTarget | null) {
    if (!(target instanceof HTMLImageElement))
      return ''
    const source = target.currentSrc || target.src
    try {
      const host = new URL(source, window.location.href).hostname
      return host.endsWith('.cdn.bspapp.com') ? source.split('?')[0] : ''
    }
    catch {
      return ''
    }
  }

  function scanImages() {
    for (const image of document.querySelectorAll<HTMLImageElement>('img')) {
      const url = imageUrl(image)
      if (!url || !image.complete)
        continue
      if (image.naturalWidth > 0)
        markLoaded(url)
      else
        markFailed(url)
    }
  }

  document.addEventListener('error', (event) => {
    const url = imageUrl(event.target)
    if (url)
      markFailed(url)
  }, true)

  document.addEventListener('load', (event) => {
    const url = imageUrl(event.target)
    if (url)
      markLoaded(url)
  }, true)

  requestAnimationFrame(scanImages)
  window.setTimeout(scanImages, 800)
  window.setTimeout(scanImages, 2500)
})
