import { createHash, createHmac } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { basename, join } from 'node:path'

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

const endpoint = env.NUXT_UNICLOUD_ENDPOINT.replace(/\/$/, '')
const spaceId = env.NUXT_UNICLOUD_SPACE_ID
const clientSecret = env.NUXT_UNICLOUD_CLIENT_SECRET

function sign(payload) {
  const source = Object.keys(payload)
    .sort()
    .filter(key => payload[key])
    .map(key => `${key}=${payload[key]}`)
    .join('&')
  return createHmac('md5', clientSecret).update(source).digest('hex')
}

async function postClient(payload) {
  const token = typeof payload.token === 'string' ? payload.token : ''
  const response = await fetch(`${endpoint}/client`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-serverless-sign': sign(payload),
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

async function upload(sourcePath, cloudPath) {
  const bytes = await readFile(sourcePath)
  const auth = await postClient({
    method: 'serverless.auth.user.anonymousAuthorize',
    params: '{}',
    spaceId,
    timestamp: Date.now(),
  })
  const accessToken = auth.accessToken
  const payload = {
    method: 'serverless.file.resource.generateProximalSign',
    params: JSON.stringify({
      env: 'public',
      filename: basename(cloudPath),
      fileId: cloudPath,
    }),
    spaceId,
    timestamp: Date.now(),
    token: accessToken,
  }
  const signature = await postClient(payload)
  const form = new FormData()
  form.append('Cache-Control', 'max-age=2592000')
  form.append('Content-Disposition', 'attachment')
  form.append('OSSAccessKeyId', signature.accessKeyId)
  form.append('Signature', signature.signature)
  form.append('host', signature.host)
  form.append('id', signature.id)
  form.append('key', signature.ossPath)
  form.append('policy', signature.policy)
  form.append('success_action_status', '200')
  if (signature.securityToken)
    form.append('x-oss-security-token', signature.securityToken)
  if (signature.ossCallbackUrl) {
    const callback = JSON.stringify({
      callbackUrl: signature.ossCallbackUrl,
      callbackBody: JSON.stringify({ fileId: signature.id, spaceId }),
      callbackBodyType: 'application/json',
    })
    form.append('callback', Buffer.from(callback).toString('base64'))
  }
  form.append('file', new Blob([bytes], { type: 'image/webp' }), basename(cloudPath))

  const response = await fetch(`https://${signature.host}`, {
    method: 'POST',
    body: form,
    signal: AbortSignal.timeout(60_000),
  })
  if (!response.ok)
    throw new Error(`${cloudPath} upload failed: HTTP ${response.status}`)

  return {
    url: `https://${signature.cdnDomain}/${signature.ossPath}`,
    key: signature.ossPath,
    filename: basename(cloudPath),
    bytes: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex'),
  }
}

async function moveToCloudPath(sourceUrl, cloudPath) {
  const auth = await postClient({
    method: 'serverless.auth.user.anonymousAuthorize',
    params: '{}',
    spaceId,
    timestamp: Date.now(),
  })
  const response = await postClient({
    method: 'serverless.function.runtime.invoke',
    params: JSON.stringify({
      functionTarget: 'keepsake-cms',
      functionArgs: {
        token: env.NUXT_CMS_CLOUD_SECRET,
        action: 'moveStorageFile',
        sourceUrl,
        cloudPath,
      },
    }),
    spaceId,
    timestamp: Date.now(),
    token: auth.accessToken,
  })
  if (!response?.ok || !response.fileID)
    throw new Error(`Unable to move ${cloudPath} into its final folder`)
  return {
    url: response.fileID,
    key: response.key,
  }
}

const files = [
  {
    source: join(process.cwd(), 'public', 'images', 'anniversaries', 'anniversary-1-2024-1200.webp'),
    cloudPath: 'keepsake/albums/years/anniversary-1-2024.webp',
  },
  {
    source: join(process.cwd(), 'public', 'images', 'anniversaries', 'anniversary-2-2025-1200.webp'),
    cloudPath: 'keepsake/albums/years/anniversary-2-2025.webp',
  },
]

const results = []
for (const file of files) {
  const uploaded = await upload(file.source, file.cloudPath)
  const moved = await moveToCloudPath(uploaded.url, file.cloudPath)
  results.push({
    ...uploaded,
    sourceUrl: uploaded.url,
    url: moved.url,
    key: moved.key,
  })
}

console.log(JSON.stringify(results, null, 2))
