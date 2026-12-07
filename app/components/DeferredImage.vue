<script setup lang="ts">
import { cmsThumbnail } from '~/utils/cmsThumbnail'

defineOptions({
  inheritAttrs: false,
})

const props = withDefaults(defineProps<{
  src: string
  alt: string
  width?: number | string
  height?: number | string
  priority?: boolean
  sizes?: string
  thumbnailWidth?: number
}>(), {
  priority: false,
  thumbnailWidth: 960,
})

const imageElement = ref<HTMLImageElement | null>(null)
const shouldLoad = ref(props.priority)
const hasLoaded = ref(false)
const progress = ref(0)
const showLoader = ref(true)
const displaySrc = computed(() => cmsThumbnail(props.src, props.thumbnailWidth))
let observer: IntersectionObserver | undefined
let progressFrame = 0
let hideTimer: ReturnType<typeof setTimeout> | undefined
let progressStartedAt = 0

function disconnectObserver() {
  observer?.disconnect()
  observer = undefined
}

function loadImage() {
  shouldLoad.value = true
  disconnectObserver()
  startProgress()
}

function stopProgress() {
  if (progressFrame) {
    cancelAnimationFrame(progressFrame)
    progressFrame = 0
  }
}

function startProgress() {
  if (hasLoaded.value || progressFrame)
    return
  progressStartedAt ||= performance.now()
  const tick = (now: number) => {
    const elapsed = now - progressStartedAt
    const eased = 92 * (1 - Math.exp(-elapsed / 650))
    progress.value = Math.min(92, Math.max(progress.value, Math.round(eased)))
    if (!hasLoaded.value)
      progressFrame = requestAnimationFrame(tick)
  }
  progressFrame = requestAnimationFrame(tick)
}

function handleLoad() {
  if (hasLoaded.value)
    return
  hasLoaded.value = true
  progress.value = 100
  stopProgress()
  hideTimer = setTimeout(() => {
    showLoader.value = false
  }, 420)
}

onMounted(() => {
  if (props.priority) {
    loadImage()
    return
  }

  if (!('IntersectionObserver' in window)) {
    loadImage()
    return
  }

  observer = new IntersectionObserver(
    (entries) => {
      if (entries.some(entry => entry.isIntersecting)) {
        loadImage()
      }
    },
    {
      rootMargin: '0px',
      threshold: 0,
    },
  )

  if (imageElement.value) {
    observer.observe(imageElement.value)
  }

  if (imageElement.value?.complete && imageElement.value.naturalWidth > 0)
    handleLoad()
})

onBeforeUnmount(() => {
  disconnectObserver()
  stopProgress()
  if (hideTimer)
    clearTimeout(hideTimer)
})

watch(
  () => props.priority,
  (priority) => {
    if (priority) {
      loadImage()
    }
  },
)
</script>

<template>
  <span class="deferred-image">
    <img
      ref="imageElement"
      v-bind="$attrs"
      :src="shouldLoad ? displaySrc : undefined"
      :alt="alt"
      :width="width"
      :height="height"
      :sizes="sizes"
      :loading="shouldLoad ? 'eager' : 'lazy'"
      :fetchpriority="priority ? 'high' : 'low'"
      decoding="async"
      class="lazy-image"
      :class="{ 'lazy-image--loaded': hasLoaded }"
      @load="handleLoad"
    >
    <Transition name="image-progress">
      <span
        v-if="showLoader"
        class="deferred-image__loading"
        :style="{ '--image-progress': `${progress}%` }"
        aria-hidden="true"
      >
        <span class="deferred-image__counter">
          <strong>{{ String(progress).padStart(2, '0') }}</strong>
          <small>%</small>
        </span>
        <span class="deferred-image__track">
          <i />
        </span>
      </span>
    </Transition>
  </span>
</template>

<style scoped>
.deferred-image {
  position: relative;
  display: block;
  width: 100%;
  height: 100%;
  overflow: hidden;
}

.lazy-image {
  position: relative;
  z-index: 1;
  opacity: 0;
  transition:
    opacity 420ms ease,
    transform 700ms cubic-bezier(0.22, 1, 0.36, 1),
    filter 450ms ease;
}

.lazy-image--loaded {
  opacity: 1;
}

.deferred-image__loading {
  position: absolute;
  z-index: 2;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  overflow: hidden;
  background:
    radial-gradient(circle at 24% 18%, rgba(255, 255, 255, 0.72), transparent 42%),
    linear-gradient(145deg, #d9d7cd 0%, #efebe1 48%, #e4e8df 100%);
  color: #173b33;
  pointer-events: none;
}

.deferred-image__loading::before {
  position: absolute;
  inset: 0;
  background-image:
    radial-gradient(rgba(33, 70, 58, 0.09) 0.5px, transparent 0.5px),
    linear-gradient(115deg, transparent 20%, rgba(255, 255, 255, 0.5) 44%, transparent 68%);
  background-size: 7px 7px, 240% 100%;
  background-position: 0 0, 120% 0;
  content: "";
  animation: image-sheen 1.8s cubic-bezier(0.22, 1, 0.36, 1) infinite;
  opacity: 0.72;
}

.deferred-image__counter {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: flex-start;
  gap: 0.1rem;
  border: 1px solid rgba(23, 59, 51, 0.12);
  border-radius: 999px;
  padding: 0.34rem 0.62rem;
  background: rgba(255, 253, 248, 0.5);
  box-shadow: 0 7px 20px rgba(31, 59, 50, 0.08);
  backdrop-filter: blur(9px);
}

.deferred-image__counter strong {
  font-family: var(--font-display);
  font-size: 1rem;
  font-weight: 500;
  letter-spacing: -0.04em;
  line-height: 1;
}

.deferred-image__counter small {
  margin-top: 0.03rem;
  font-size: 0.48rem;
  font-weight: 700;
  opacity: 0.55;
}

.deferred-image__track {
  position: relative;
  z-index: 1;
  width: 3rem;
  height: 2px;
  overflow: hidden;
  margin-top: 0.55rem;
  border-radius: 999px;
  background: rgba(23, 59, 51, 0.12);
}

.deferred-image__track i {
  display: block;
  width: var(--image-progress);
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, #2e725c, #e5b45b);
  transition: width 180ms linear;
}

.image-progress-leave-active {
  transition: opacity 340ms ease;
}

.image-progress-leave-to {
  opacity: 0;
}

@keyframes image-sheen {
  to {
    background-position: 0 0, -120% 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .deferred-image__loading::before {
    animation: none;
  }

  .lazy-image,
  .deferred-image__track i,
  .image-progress-leave-active {
    transition: none;
  }
}
</style>
