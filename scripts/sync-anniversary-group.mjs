import { createHmac } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

const envText = await readFile(join(process.cwd(), '.env.local'), 'utf8')
const env = Object.fromEntries(
  envText
    .split(/\r?\n/)
    .filter(line => line && !line.trim().startsWith('#') && line.includes('='))
    .map((line) => {
      const separator = line.indexOf('=')
      return [
        line.slice(0, separator).trim(),
        line.slice(separator + 1).trim().replace(/^['"]|['"]$/g, ''),
      ]
    }),
)
const dbInit = JSON.parse(
  await readFile(join(process.cwd(), 'uniCloud-aliyun', 'database', 'db_init.json'), 'utf8'),
)
const group = dbInit.keepsake_albums.data.find(album => album.slug === 'years')
if (!group)
  throw new Error('The years album is missing from db_init.json')

function sign(payload, secret) {
  const source = Object.keys(payload)
    .sort()
    .filter(key => payload[key])
    .map(key => `${key}=${payload[key]}`)
    .join('&')
  return createHmac('md5', secret).update(source).digest('hex')
}

async function postClient(payload) {
  const token = typeof payload.token === 'string' ? payload.token : ''
  const response = await fetch(`${env.NUXT_UNICLOUD_ENDPOINT.replace(/\/$/, '')}/client`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-serverless-sign': sign(payload, env.NUXT_UNICLOUD_CLIENT_SECRET),
      ...(token ? { 'x-basement-token': token } : {}),
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(30_000),
  })
  const body = await response.json()
  if (!response.ok || body.error)
    throw new Error(body.error?.message || `uniCloud request failed: HTTP ${response.status}`)
  return body.data ?? body.result
}

async function invoke(data) {
  const auth = await postClient({
    method: 'serverless.auth.user.anonymousAuthorize',
    params: '{}',
    spaceId: env.NUXT_UNICLOUD_SPACE_ID,
    timestamp: Date.now(),
  })
  return await postClient({
    method: 'serverless.function.runtime.invoke',
    params: JSON.stringify({
      functionTarget: 'keepsake-cms',
      functionArgs: {
        token: env.NUXT_CMS_CLOUD_SECRET,
        action: 'list',
        resource: 'albums',
        query: {
          search: 'years',
          enabled: 'all',
          page: 1,
          pageSize: 100,
        },
        ...data,
      },
    }),
    spaceId: env.NUXT_UNICLOUD_SPACE_ID,
    timestamp: Date.now(),
    token: auth.accessToken,
  })
}

const listing = await invoke({})
const existing = (listing?.items ?? []).find(album => album.slug === 'years' || album._id === 'anniversary-years')
const data = { ...group }
delete data._id
delete data.created_at
delete data.updated_at

let result
if (existing) {
  result = await invoke({
    action: 'update',
    resource: 'albums',
    id: existing._id,
    data,
  })
}
else {
  result = await invoke({
    action: 'create',
    resource: 'albums',
    data,
  })
}

console.log(JSON.stringify({
  mode: existing ? 'updated' : 'created',
  id: result?.id ?? existing?._id ?? null,
  slug: group.slug,
  photos: group.photos.length,
}, null, 2))
