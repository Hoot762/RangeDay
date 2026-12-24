import { describe, expect, it } from 'vitest'
import worker from '../worker.js'

const request = new Request('https://range.example/api/me')

describe('Worker development authentication', () => {
  it('accepts the configured development identity only in local mode', async () => {
    const response = await worker.fetch(request, {
      ENVIRONMENT: 'local',
      ALLOW_DEV_AUTH: 'true',
      DEV_USER_EMAIL: 'dev@example.com',
    })

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({ email: 'dev@example.com' })
  })

  it.each([
    { ENVIRONMENT: 'production', ALLOW_DEV_AUTH: 'true', DEV_USER_EMAIL: 'dev@example.com' },
    { ENVIRONMENT: 'local', ALLOW_DEV_AUTH: 'false', DEV_USER_EMAIL: 'dev@example.com' },
    { ENVIRONMENT: 'local', ALLOW_DEV_AUTH: 'true', DEV_USER_EMAIL: '' },
  ])('refuses incomplete or non-local development authentication', async env => {
    const response = await worker.fetch(request, env)

    expect(response.status).toBe(401)
  })
})
