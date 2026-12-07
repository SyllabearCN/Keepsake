<script setup lang="ts">
import { Modal, message } from 'ant-design-vue'
import {
  cloudStorageKeyFromUrl,
  isManagedAlbumStorageKey,
} from '#shared/cms'
import type { AlbumPhoto, AlbumRecord, ListResponse } from '#shared/cms'
import { deleteCmsFiles, getCmsFileInfo } from '~/utils/cmsCloud'

const props = defineProps<{
  open: boolean
  record?: AlbumRecord | null
  preset?: Partial<AlbumRecord>
  lockedSlug?: string
  editorTitle?: string
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  'saved': []
}>()

const { request, errorMessage } = useCmsApi()
const formRef = ref()
const saving = ref(false)
const photos = ref<AlbumPhoto[]>([])
const cover = ref('')
const initialPhotoKeys = ref<string[]>([])
const transientPhotoUrls = ref<string[]>([])
const pendingDeletionUrls = ref<string[]>([])
const persistedPhotos = ref<AlbumPhoto[]>([])
const persistedCover = ref('')
let persistedSync = Promise.resolve()
const form = reactive({
  title: '',
  slug: '',
  date: '',
  description: '',
  sort_order: 0,
  enabled: true,
})
const storageSlug = computed(() => {
  if (props.lockedSlug)
    return props.lockedSlug
  const source = form.slug || `${form.title}-${form.date}`
  const slug = source
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  return slug || form.date || 'album'
})

watch(photos, (items) => {
  const initial = new Set(initialPhotoKeys.value)
  const known = new Set(transientPhotoUrls.value)
  for (const photo of items) {
    const key = photo.key || cloudStorageKeyFromUrl(photo.url)
    if (key && isManagedAlbumStorageKey(key) && !initial.has(key) && !known.has(photo.url)) {
      transientPhotoUrls.value = [...transientPhotoUrls.value, photo.url]
      known.add(photo.url)
    }
  }
}, { deep: true })

function normalizePhotos(items: AlbumPhoto[]) {
  return items.map((photo) => {
    const key = photo.key || cloudStorageKeyFromUrl(photo.url)
    if (!key || !isManagedAlbumStorageKey(key)) {
      throw new Error(`照片「${photo.filename || photo.url}」不是 keepsake/albums 下的云存储文件。`)
    }
    return { ...photo, key }
  })
}

async function validateStoredFiles(items: AlbumPhoto[]) {
  const urls = items.map(photo => photo.url)
  const info = await getCmsFileInfo(urls)
  const available = new Set(
    info.flatMap(item => [item.fileId, item.url]).filter((value): value is string => Boolean(value)),
  )
  const missing = urls.filter(url => !available.has(url))
  if (missing.length) {
    throw new Error(`有 ${missing.length} 张照片在云存储中不存在，请重新上传后再保存。`)
  }
}

async function validateAlbumOwnership(items: AlbumPhoto[]) {
  const response = await request<ListResponse<AlbumRecord>>('/api/cms/resources/albums', {
    query: {
      enabled: 'all',
      page: 1,
      pageSize: 100,
    },
  })
  const otherAlbums = response.items.filter(album => album._id !== props.record?._id)
  const duplicateSlug = otherAlbums.find(album => album.slug === storageSlug.value)
  if (duplicateSlug) {
    throw new Error(`相册标识「${storageSlug.value}」已被「${duplicateSlug.title}」使用。`)
  }

  const owners = new Map<string, string>()
  for (const album of otherAlbums) {
    for (const photo of album.photos) {
      const key = photo.key || cloudStorageKeyFromUrl(photo.url)
      if (key)
        owners.set(key, album.title)
    }
  }
  const conflict = items.find(photo => owners.has(photo.key!))
  if (conflict) {
    throw new Error(`照片「${conflict.filename || conflict.key}」已被「${owners.get(conflict.key!)}」引用，不能重复关联同一个云文件。`)
  }
}

async function removeStorageFiles(urls: string[]) {
  if (!urls.length)
    return
  await deleteCmsFiles(urls)
}

async function cleanupTransientUploads() {
  if (!transientPhotoUrls.value.length)
    return
  await removeStorageFiles(transientPhotoUrls.value)
  transientPhotoUrls.value = []
}

function removeLocalPhoto(index: number) {
  const removed = photos.value[index]
  const next = photos.value.filter((_, photoIndex) => photoIndex !== index)
  photos.value = next
  if (removed?.url === cover.value)
    cover.value = next[0]?.url ?? ''
  return removed
}

function handlePhotoUploaded({ photo }: { photo: AlbumPhoto, index: number }) {
  persistedSync = persistedSync.then(async () => {
    if (!props.record)
      return
    const nextPersisted = [...persistedPhotos.value, photo]
    const nextCover = persistedCover.value || photo.url
    try {
      await request(`/api/cms/resources/albums/${props.record._id}`, {
        method: 'PUT',
        body: {
          ...props.record,
          photos: nextPersisted,
          list: nextPersisted.map(item => item.url),
          cover: nextCover,
        },
      })
      persistedPhotos.value = nextPersisted
      persistedCover.value = nextCover
      initialPhotoKeys.value = nextPersisted
        .map(item => item.key || cloudStorageKeyFromUrl(item.url))
        .filter(Boolean)
      transientPhotoUrls.value = transientPhotoUrls.value.filter(url => url !== photo.url)
      emit('saved')
    }
    catch (cause) {
      try {
        await deleteCmsFiles([photo.url])
      }
      finally {
        transientPhotoUrls.value = transientPhotoUrls.value.filter(url => url !== photo.url)
        removeLocalPhoto(photos.value.findIndex(item => item.url === photo.url))
      }
      message.error(`照片入库失败，已回滚云端上传：${errorMessage(cause)}`)
    }
  })
  void persistedSync
}

async function deletePhoto(index: number) {
  const photo = photos.value[index]
  if (!photo)
    return
  const key = photo.key || cloudStorageKeyFromUrl(photo.url)
  const persisted = persistedPhotos.value.some(item => (
    (item.key || cloudStorageKeyFromUrl(item.url)) === key
  ))

  Modal.confirm({
    title: '永久删除这张照片？',
    content: persisted
      ? '该照片会立即从云数据库移除，并从 uniCloud 云存储中永久删除，操作无法恢复。'
      : '这张尚未保存的照片会从云存储中永久删除，操作无法恢复。',
    okText: '确认永久删除',
    cancelText: '取消',
    okType: 'danger',
    async onOk() {
      await persistedSync
      const nextPersisted = persistedPhotos.value.filter(item => (
        (item.key || cloudStorageKeyFromUrl(item.url)) !== key
      ))
      const nextPersistedCover = persistedCover.value === photo.url
        ? nextPersisted[0]?.url ?? ''
        : persistedCover.value

      try {
        if (persisted) {
          if (!props.record)
            throw new Error('无法定位当前相册记录。')
          await request(`/api/cms/resources/albums/${props.record._id}`, {
            method: 'PUT',
            body: {
              ...props.record,
              photos: nextPersisted,
              list: nextPersisted.map(item => item.url),
              cover: nextPersistedCover,
            },
          })
        }

        if (key && isManagedAlbumStorageKey(key))
          await deleteCmsFiles([photo.url])

        if (persisted) {
          persistedPhotos.value = nextPersisted
          persistedCover.value = nextPersistedCover
          initialPhotoKeys.value = nextPersisted
            .map(item => item.key || cloudStorageKeyFromUrl(item.url))
            .filter(Boolean)
          emit('saved')
        }
        transientPhotoUrls.value = transientPhotoUrls.value.filter(url => url !== photo.url)
        removeLocalPhoto(photos.value.findIndex(item => item.url === photo.url))
        message.success('照片已从云存储和相册记录中删除')
      }
      catch (cause) {
        if (persisted) {
          try {
            await request(`/api/cms/resources/albums/${props.record!._id}`, {
              method: 'PUT',
              body: {
                ...props.record,
                photos: persistedPhotos.value,
                list: persistedPhotos.value.map(item => item.url),
                cover: persistedCover.value,
              },
            })
          }
          catch {
            message.error('删除失败，数据库回滚也失败，请立即运行“检查一致性”。')
            return
          }
        }
        message.error(errorMessage(cause))
      }
    },
  })
}

function reset() {
  const record = props.record
  form.title = record?.title ?? props.preset?.title ?? ''
  form.slug = props.lockedSlug ?? record?.slug ?? props.preset?.slug ?? ''
  form.date = record?.date ?? props.preset?.date ?? new Date().toISOString().slice(0, 10)
  form.description = record?.description ?? props.preset?.description ?? ''
  form.sort_order = record?.sort_order ?? props.preset?.sort_order ?? 0
  form.enabled = record?.enabled ?? props.preset?.enabled ?? true
  photos.value = record?.photos?.map(photo => ({ ...photo })) ?? []
  cover.value = record?.cover ?? photos.value[0]?.url ?? ''
  persistedPhotos.value = record?.photos?.map(photo => ({ ...photo })) ?? []
  persistedCover.value = record?.cover ?? persistedPhotos.value[0]?.url ?? ''
  initialPhotoKeys.value = photos.value
    .map(photo => photo.key || cloudStorageKeyFromUrl(photo.url))
    .filter(Boolean)
  transientPhotoUrls.value = []
  pendingDeletionUrls.value = []
  formRef.value?.clearValidate()
}

watch(() => props.open, (open) => {
  if (open) {
    reset()
  }
})

async function save() {
  await formRef.value?.validate()
  await persistedSync
  if (!photos.value.length) {
    message.warning('请至少添加一张照片')
    return
  }

  saving.value = true
  try {
    const normalizedPhotos = normalizePhotos(photos.value)
    await validateStoredFiles(normalizedPhotos)
    await validateAlbumOwnership(normalizedPhotos)
    const body = {
      ...form,
      slug: storageSlug.value,
      cover: cover.value || photos.value[0]?.url,
      photos: normalizedPhotos,
      list: normalizedPhotos.map(photo => photo.url),
    }
    await request(
      props.record
        ? `/api/cms/resources/albums/${props.record._id}`
        : '/api/cms/resources/albums',
      {
        method: props.record ? 'PUT' : 'POST',
        body,
      },
    )

    const currentKeys = new Set(normalizedPhotos.map(photo => photo.key))
    const removedUrls = pendingDeletionUrls.value.length
      ? pendingDeletionUrls.value
      : persistedPhotos.value
          .filter(photo => !currentKeys.has(photo.key || cloudStorageKeyFromUrl(photo.url)))
          .map(photo => photo.url)
    pendingDeletionUrls.value = removedUrls
    await removeStorageFiles(removedUrls)
    pendingDeletionUrls.value = []
    photos.value = normalizedPhotos
    persistedPhotos.value = normalizedPhotos.map(photo => ({ ...photo }))
    persistedCover.value = cover.value || normalizedPhotos[0]?.url || ''
    initialPhotoKeys.value = normalizedPhotos.map(photo => photo.key!).filter(Boolean)
    transientPhotoUrls.value = []
    message.success(props.record ? '相册已更新，云存储与数据库已同步' : '相册已创建，照片已同步')
    emit('update:open', false)
    emit('saved')
  }
  catch (cause) {
    if (pendingDeletionUrls.value.length) {
      emit('saved')
      message.warning('照片记录已保存，但旧云文件尚未清理。请再次点击保存以完成同步。')
      return
    }
    try {
      await cleanupTransientUploads()
    }
    catch {
      message.warning('保存失败，且本次新上传文件未能自动清理，请稍后重试。')
    }
    message.error(errorMessage(cause))
  }
  finally {
    saving.value = false
  }
}

async function cancel() {
  await persistedSync
  if (pendingDeletionUrls.value.length) {
    try {
      await removeStorageFiles(pendingDeletionUrls.value)
      pendingDeletionUrls.value = []
    }
    catch (cause) {
      message.error(errorMessage(cause))
      return
    }
  }

  try {
    await cleanupTransientUploads()
    emit('update:open', false)
  }
  catch (cause) {
    message.error(`未保存照片的云端清理失败：${errorMessage(cause)}`)
  }
}
</script>

<template>
  <a-drawer
    :open="open"
    :title="editorTitle || (record ? '编辑相册' : '新建相册')"
    width="min(940px, 100vw)"
    root-class-name="cms-editor-drawer"
    :destroy-on-close="true"
    :mask-closable="true"
    :keyboard="true"
    @close="cancel"
  >
    <a-form
      ref="formRef"
      :model="form"
      layout="vertical"
      required-mark="optional"
    >
      <div class="form-grid">
        <a-form-item
          label="相册名称"
          name="title"
          :rules="[{ required: true, message: '请输入相册名称' }]"
        >
          <a-input
            v-model:value="form.title"
            placeholder="例如：海边周末"
          />
        </a-form-item>
        <a-form-item
          label="稳定标识（Slug）"
          name="slug"
        >
          <a-input
            v-model:value="form.slug"
            placeholder="留空会根据名称和日期生成"
            :disabled="Boolean(lockedSlug || record)"
          />
        </a-form-item>
        <a-form-item
          label="拍摄日期"
          name="date"
          :rules="[{ required: true, message: '请选择日期' }]"
        >
          <a-input
            v-model:value="form.date"
            type="date"
          />
        </a-form-item>
        <a-form-item
          label="是否启用"
          name="enabled"
        >
          <a-switch
            v-model:checked="form.enabled"
            :disabled="Boolean(lockedSlug)"
          />
        </a-form-item>
      </div>

      <a-form-item label="相册说明">
        <a-textarea
          v-model:value="form.description"
          :rows="3"
          placeholder="写下这次记录的一句话说明"
          show-count
          :maxlength="240"
        />
      </a-form-item>

      <a-form-item label="排序">
        <a-input-number
          v-model:value="form.sort_order"
          :min="0"
          style="width: 100%"
        />
      </a-form-item>

      <CmsPhotoManager
        v-model="photos"
        v-model:cover="cover"
        :album-slug="storageSlug"
        @remove="deletePhoto"
        @uploaded="handlePhotoUploaded"
      />
    </a-form>

    <template #footer>
      <div class="cms-editor-footer">
        <a-button @click="cancel">
          取消
        </a-button>
        <a-button
          type="primary"
          :loading="saving"
          @click="save"
        >
          {{ record ? '保存修改' : '创建相册' }}
        </a-button>
      </div>
    </template>
  </a-drawer>
</template>

<style scoped>
.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 1rem;
}

@media (max-width: 620px) {
  .form-grid {
    grid-template-columns: 1fr;
  }
}
</style>
