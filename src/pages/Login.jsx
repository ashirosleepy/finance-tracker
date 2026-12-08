import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { ensureDefaultCategories } from '../lib/queries'

export default function Login() {
  const { user, signInWithPassword, signUp } = useAuth()
  const [mode, setMode] = useState('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)

  if (user) return <Navigate to="/" replace />

  async function handleSubmit(e) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      if (mode === 'signin') {
        const { error } = await signInWithPassword(email, password)
        if (error) throw error
      } else {
        const { data, error } = await signUp(email, password)
        if (error) throw error
        if (data.user) await ensureDefaultCategories(data.user.id)
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 via-brand-50/40 to-slate-100 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 px-4">
      <form onSubmit={handleSubmit} className="card w-full max-w-sm space-y-5 p-6 sm:p-7">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 text-white flex items-center justify-center text-2xl font-bold shadow-md shadow-brand-600/25">
            ₫
          </div>
          <h1 className="text-xl font-bold tracking-tight">Quản lý tài chính cá nhân</h1>
          <p className="text-xs text-slate-400">
            {mode === 'signin' ? 'Đăng nhập để theo dõi thu chi & tài sản' : 'Tạo tài khoản mới để bắt đầu'}
          </p>
        </div>

        <div>
          <label htmlFor="login-email" className="label">Email</label>
          <input id="login-email" type="email" required className="input" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div>
          <label htmlFor="login-password" className="label">Mật khẩu</label>
          <input id="login-password" type="password" required minLength={6} className="input" placeholder="••••••" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>

        {error && (
          <p className="text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/60 rounded-xl px-3 py-2">
            {error}
          </p>
        )}

        <button type="submit" disabled={loading} className="btn-primary w-full">
          {loading ? 'Đang xử lý...' : mode === 'signin' ? 'Đăng nhập' : 'Đăng ký'}
        </button>

        <button
          type="button"
          className="text-xs text-slate-500 hover:text-brand-600 dark:text-slate-400 w-full text-center transition-colors"
          onClick={() => setMode(mode === 'signin' ? 'signup' : 'signin')}
        >
          {mode === 'signin' ? 'Chưa có tài khoản? Đăng ký' : 'Đã có tài khoản? Đăng nhập'}
        </button>
      </form>
    </div>
  )
}
