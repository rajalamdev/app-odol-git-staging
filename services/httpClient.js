import { useRuntimeConfig } from '#imports'

const DEFAULT_BASE_URL = 'https://odol.citakelolakreasi.id/api'

const resolveBaseURL = () => {
  try {
    const { public: { apiBaseUrl } = {} } = useRuntimeConfig()
    if (apiBaseUrl) {
      return apiBaseUrl
    }
  } catch {
    // No active Nuxt app context, fall back to env variables
  }

  if (typeof process !== 'undefined' && process.env?.NUXT_PUBLIC_API_BASE_URL) {
    return process.env.NUXT_PUBLIC_API_BASE_URL
  }

  if (typeof import.meta !== 'undefined' && import.meta.env?.NUXT_PUBLIC_API_BASE_URL) {
    return import.meta.env.NUXT_PUBLIC_API_BASE_URL
  }

  return DEFAULT_BASE_URL
}

let clientPromise

const createHttpClient = async () => {
  if (clientPromise) {
    return clientPromise
  }

  clientPromise = (async () => {
    const axiosModule = await import('axios')
    const axios = axiosModule.default ?? axiosModule

    const instance = axios.create({
      baseURL: resolveBaseURL(),
      timeout: 15000,
      headers: {
        'Content-Type': 'application/json'
      }
    })

    instance.interceptors.response.use(
      response => response.data,
      error => {
        const responseData = error?.response?.data
        if (responseData?.message) {
          const normalizedError = new Error(responseData.message)
          normalizedError.statusCode = responseData.statusCode || error.response?.status
          normalizedError.cause = error
          throw normalizedError
        }

        if (error?.message) {
          throw error
        }

        throw new Error('Unexpected API error')
      }
    )

    return instance
  })()

  return clientPromise
}

export const httpClient = {
  async get(endpoint, config = {}) {
    const client = await createHttpClient()
    return client.get(endpoint, config)
  },
  async post(endpoint, data = {}, config = {}) {
    const client = await createHttpClient()
    return client.post(endpoint, data, config)
  }
}
