import { afterEach, describe, expect, it, vi } from 'vitest'
import { loginPanelInstance, verifyUserSession } from '@/background/apiClient'

function mockFetchData(data: unknown) {
  vi.stubGlobal('fetch', vi.fn(async () => ({
    ok: true,
    status: 200,
    json: async () => ({ code: 0, msg: 'success', data }),
  })))
}

describe('apiClient userId parsing', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('login falls back to id when backend returns userId=0', async () => {
    // Regression: backend Login returned User with userId (gorm:"-") unset = 0
    // and id = real ID; `??` does not fall through on 0.
    mockFetchData({ id: 1, userId: 0, username: 'landon', name: 'landy', role: 1, token: 'tok-123' })
    const res = await loginPanelInstance('https://lee.example.com', { username: 'landon', password: 'x' }, 'zh-CN')
    expect(res.userId).toBe(1)
    expect(res.token).toBe('tok-123')
  })

  it('login prefers non-zero userId', async () => {
    mockFetchData({ id: 1, userId: 7, username: 'landon', token: 'tok-123' })
    const res = await loginPanelInstance('https://lee.example.com', { username: 'landon', password: 'x' }, 'zh-CN')
    expect(res.userId).toBe(7)
  })

  it('verifyUserSession falls back to id when userId=0', async () => {
    mockFetchData({ id: 3, userId: 0, name: 'landy', role: 1 })
    const res = await verifyUserSession('https://lee.example.com', 'tok-123')
    expect(res.userId).toBe(3)
  })
})
