export function useImageServiceStatus() {
  const failedImages = useState<string[]>('image-service-failed-images', () => [])

  function markFailed(url: string) {
    if (!url || failedImages.value.includes(url))
      return
    failedImages.value = [...failedImages.value, url]
  }

  function markLoaded(url: string) {
    if (!url || !failedImages.value.includes(url))
      return
    failedImages.value = failedImages.value.filter(item => item !== url)
  }

  return {
    failedImages,
    failureCount: computed(() => failedImages.value.length),
    hasFailure: computed(() => failedImages.value.length > 0),
    markFailed,
    markLoaded,
  }
}
