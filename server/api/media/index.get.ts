import { getUniCloudContent } from '../../utils/unicloudContent'

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store, no-cache, must-revalidate')
  const content = await getUniCloudContent()
  return content.manifest
})
