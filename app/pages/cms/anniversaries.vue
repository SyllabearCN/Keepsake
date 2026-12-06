<script setup lang="ts">
import { EditOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons-vue'
import type { AlbumRecord, ListResponse } from '#shared/cms'
import { cmsThumbnail } from '~/utils/cmsThumbnail'

definePageMeta({
  layout: 'cms',
  middleware: 'cms-auth',
})

useHead({ title: '周年照片' })

const { request, errorMessage } = useCmsApi()
const group = ref<AlbumRecord | null>(null)
const loading = ref(false)
const error = ref('')
const editorOpen = ref(false)

const preset: Partial<AlbumRecord> = {
  title: '周年照片',
  slug: 'years',
  date: '2024-01-01',
  description: '结婚周年照片组，照片统一保存在 keepsake/albums/years。',
  sort_order: 0,
  enabled: false,
}

const photos = computed(() => group.value?.photos ?? [])
const cover = computed(() => group.value?.cover || photos.value[0]?.url || '')

async function load() {
  loading.value = true
  error.value = ''
  try {
    const response = await request<ListResponse<AlbumRecord>>('/api/cms/resources/albums', {
      query: {
        search: 'years',
        enabled: 'all',
        page: 1,
        pageSize: 100,
      },
    })
    group.value = response.items.find(album => album.slug === 'years' || album._id === 'anniversary-years') ?? null
  }
  catch (cause) {
    error.value = errorMessage(cause)
  }
  finally {
    loading.value = false
  }
}

function openEditor() {
  editorOpen.value = true
}

function preview() {
  window.open('/about#anniversary-wall', '_blank', 'noopener')
}

onMounted(load)
</script>

<template>
  <div>
    <CmsPageHeader
      eyebrow="ANNIVERSARY PHOTO GROUP"
      title="周年照片"
      description="展厅周年照片统一作为一组保存在 uniCloud 的 keepsake/albums/years 文件夹。新增、替换、删除和排序后，展厅会直接读取这组照片。"
    >
      <template #actions>
        <a-button
          v-if="group"
          @click="preview"
        >
          查看展厅
        </a-button>
        <a-button
          class="cms-add-button"
          type="primary"
          @click="openEditor"
        >
          <component :is="group ? EditOutlined : PlusOutlined" />
          {{ group ? '编辑照片组' : '创建照片组' }}
        </a-button>
      </template>
    </CmsPageHeader>

    <a-alert
      v-if="error"
      class="page-alert"
      type="error"
      show-icon
      :message="error"
    >
      <template #action>
        <a-button
          size="small"
          @click="load"
        >
          重试
        </a-button>
      </template>
    </a-alert>

    <a-spin :spinning="loading">
      <section
        v-if="group"
        class="cms-card anniversary-overview"
      >
        <div class="anniversary-overview__hero">
          <img
            v-if="cover"
            :src="cmsThumbnail(cover, 1200)"
            :alt="group.title"
          >
          <div class="anniversary-overview__shade" />
          <div class="anniversary-overview__copy">
            <span>KEEPSAKE / ALBUMS / YEARS</span>
            <h2>{{ group.title }}</h2>
            <p>{{ group.description || '结婚周年照片组' }}</p>
            <div>
              <strong>{{ photos.length }}</strong>
              <small>张周年照片</small>
            </div>
          </div>
        </div>

        <div class="anniversary-overview__toolbar">
          <div>
            <strong>照片组内容</strong>
            <small>照片顺序与展厅中的展示顺序一致</small>
          </div>
          <a-button @click="load">
            <ReloadOutlined />
            刷新
          </a-button>
        </div>

        <div
          v-if="photos.length"
          class="anniversary-overview__grid"
        >
          <figure
            v-for="(photo, index) in photos"
            :key="photo.id || photo.url"
          >
            <img
              :src="cmsThumbnail(photo.url, 480)"
              :alt="photo.filename || `周年照片 ${index + 1}`"
              loading="lazy"
              decoding="async"
            >
            <figcaption>
              <span>{{ photo.year || photo.filename?.match(/20\d{2}/)?.[0] || `照片 ${index + 1}` }}</span>
              <small>{{ photo.filename || photo.key || photo.url }}</small>
            </figcaption>
          </figure>
        </div>
        <div
          v-else
          class="cms-empty"
        >
          <div>
            <h3>照片组还是空的</h3>
            <p>打开编辑器上传周年照片，文件会保存到 keepsake/albums/years。</p>
            <a-button
              type="primary"
              @click="openEditor"
            >
              上传照片
            </a-button>
          </div>
        </div>
      </section>

      <section
        v-else-if="!loading"
        class="cms-card cms-panel"
      >
        <div class="cms-empty">
          <div>
            <div class="cms-empty__orb">
              ♡
            </div>
            <h3>还没有周年照片组</h3>
            <p>创建后会使用固定标识 years，并把照片存入 keepsake/albums/years。</p>
            <a-button
              type="primary"
              @click="openEditor"
            >
              创建周年照片组
            </a-button>
          </div>
        </div>
      </section>
    </a-spin>

    <CmsAlbumEditor
      v-model:open="editorOpen"
      :record="group"
      :preset="preset"
      locked-slug="years"
      editor-title="编辑周年照片组"
      @saved="load"
    />
  </div>
</template>

<style scoped>
.page-alert {
  margin-bottom: 1rem;
}

.anniversary-overview {
  overflow: hidden;
}

.anniversary-overview__hero {
  position: relative;
  display: grid;
  min-height: 24rem;
  align-items: end;
  overflow: hidden;
  padding: clamp(1.5rem, 4vw, 3rem);
  color: white;
  background: #173b33;
}

.anniversary-overview__hero > img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.anniversary-overview__shade {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(8, 28, 23, 0.05), rgba(8, 28, 23, 0.9));
}

.anniversary-overview__copy {
  position: relative;
  z-index: 1;
  max-width: 34rem;
}

.anniversary-overview__copy > span {
  color: #f0ca7c;
  font-size: 0.62rem;
  font-weight: 750;
  letter-spacing: 0.16em;
}

.anniversary-overview__copy h2 {
  margin: 0.8rem 0 0;
  font-family: var(--font-display);
  font-size: clamp(2.2rem, 5vw, 4rem);
  font-weight: 500;
  letter-spacing: -0.04em;
}

.anniversary-overview__copy p {
  margin: 0.7rem 0 0;
  color: rgba(255, 255, 255, 0.66);
  line-height: 1.7;
}

.anniversary-overview__copy div {
  display: flex;
  align-items: baseline;
  gap: 0.35rem;
  margin-top: 1.2rem;
}

.anniversary-overview__copy strong {
  font-family: var(--font-display);
  font-size: 2rem;
  font-weight: 500;
}

.anniversary-overview__copy small {
  color: rgba(255, 255, 255, 0.58);
  font-size: 0.68rem;
}

.anniversary-overview__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 1.25rem;
}

.anniversary-overview__toolbar > div {
  display: flex;
  flex-direction: column;
}

.anniversary-overview__toolbar strong {
  color: var(--cms-ink);
  font-size: 0.82rem;
}

.anniversary-overview__toolbar small {
  margin-top: 0.2rem;
  color: var(--cms-muted);
  font-size: 0.68rem;
}

.anniversary-overview__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr));
  gap: 0.8rem;
  padding: 0 1.25rem 1.25rem;
}

.anniversary-overview__grid figure {
  overflow: hidden;
  margin: 0;
  border: 1px solid var(--cms-line);
  border-radius: 0.9rem;
  background: var(--cms-surface-soft);
}

.anniversary-overview__grid img {
  display: block;
  width: 100%;
  aspect-ratio: 3 / 4;
  object-fit: cover;
}

.anniversary-overview__grid figcaption {
  display: flex;
  min-width: 0;
  flex-direction: column;
  padding: 0.65rem;
}

.anniversary-overview__grid figcaption span {
  color: var(--cms-ink);
  font-weight: 700;
}

.anniversary-overview__grid figcaption small {
  overflow: hidden;
  margin-top: 0.18rem;
  color: var(--cms-muted);
  font-size: 0.58rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (max-width: 640px) {
  .anniversary-overview__hero {
    min-height: 20rem;
  }

  .anniversary-overview__toolbar {
    align-items: stretch;
    flex-direction: column;
  }

  .anniversary-overview__grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
