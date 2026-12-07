import { getHomeContent } from '../../utils/unicloudContent'

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store, no-cache, must-revalidate')
  return await getHomeContent()
})
