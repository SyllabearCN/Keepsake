<script setup lang="ts">
import { ReloadOutlined, WarningOutlined } from '@ant-design/icons-vue'

const { failureCount, hasFailure } = useImageServiceStatus()
const mounted = ref(false)

onMounted(() => {
  mounted.value = true
})

function reload() {
  window.location.reload()
}
</script>

<template>
  <Transition name="service-alert">
    <div
      v-if="mounted && hasFailure"
      class="image-service-banner"
      role="alert"
      aria-live="assertive"
    >
      <span class="image-service-banner__icon">
        <WarningOutlined />
      </span>
      <div class="image-service-banner__copy">
        <strong>部分照片暂时无法显示</strong>
        <span>可能是云存储 CDN 或网络暂时异常，已检测到 {{ failureCount }} 张图片加载失败。</span>
      </div>
      <button
        type="button"
        @click="reload"
      >
        <ReloadOutlined />
        重新加载
      </button>
    </div>
  </Transition>
</template>

<style scoped>
.image-service-banner {
  display: flex;
  width: min(calc(100% - 2rem), 58rem);
  align-items: center;
  gap: 0.7rem;
  margin: 0.55rem auto 0;
  border: 1px solid rgba(167, 72, 48, 0.22);
  border-radius: 1rem;
  padding: 0.65rem 0.8rem;
  color: #713a2e;
  background: rgba(255, 246, 240, 0.97);
  box-shadow: 0 12px 32px rgba(70, 38, 28, 0.14);
  backdrop-filter: blur(14px);
}

.image-service-banner__icon {
  display: grid;
  width: 1.9rem;
  height: 1.9rem;
  flex: none;
  place-items: center;
  border-radius: 50%;
  color: #b5543f;
  background: #fbe5de;
}

.image-service-banner__copy {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
}

.image-service-banner__copy strong {
  font-size: 0.75rem;
}

.image-service-banner__copy span {
  margin-top: 0.12rem;
  color: #8a6258;
  font-size: 0.65rem;
  line-height: 1.4;
}

.image-service-banner button {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 0.3rem;
  border: 1px solid rgba(167, 72, 48, 0.25);
  border-radius: 999px;
  padding: 0.42rem 0.7rem;
  color: #8d4332;
  background: white;
  font-size: 0.67rem;
  font-weight: 650;
  cursor: pointer;
}

.service-alert-enter-active,
.service-alert-leave-active {
  transition:
    opacity 180ms ease,
    transform 180ms ease;
}

.service-alert-enter-from,
.service-alert-leave-to {
  opacity: 0;
  transform: translateY(-0.4rem);
}

@media (max-width: 640px) {
  .image-service-banner {
    width: calc(100% - 1rem);
    align-items: flex-start;
    padding: 0.55rem 0.65rem;
  }

  .image-service-banner__copy span {
    display: none;
  }

  .image-service-banner button {
    padding-inline: 0.55rem;
  }
}
</style>
