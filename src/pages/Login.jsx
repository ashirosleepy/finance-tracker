import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { ensureDefaultCategories } from '../lib/queries'
import Mascot from '../components/Mascot'
import Petals from '../components/Petals'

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
    <div className="relative min-h-screen flex items-center justify-center px-4 overflow-hidden">
      <Petals />
      <span aria-hidden="true" className="absolute top-[12%] left-[12%] text-3xl text-sakura-300 animate-twinkle">♥</span>
      <span aria-hidden="true" className="absolute top-[22%] right-[14%] text-2xl text-slate-300 animate-twinkle" style={{ animationDelay: '0.8s' }}>✧</span>
      <span aria-hidden="true" className="absolute bottom-[16%] left-[18%] text-2xl text-brand-300 animate-twinkle" style={{ animationDelay: '1.4s' }}>♥</span>
      <form onSubmit={handleSubmit} className="card relative z-10 w-full max-w-sm space-y-5 p-6 sm:p-8 mt-10">
        <div className="text-center space-y-2">
          <div className="-mt-16 mx-auto w-24 h-24 rounded-full bg-white dark:bg-slate-800 ring-4 ring-sakura-200 dark:ring-brand-500/40 shadow-glow flex items-center justify-center animate-float">
            <Mascot className="w-20 h-20" />
          </div>
          <h1 className="page-title text-2xl pt-1">Quản lý tài chính cá nhân</h1>
          <p className="text-xs text-slate-400">
            {mode === 'signin' ? 'Okaeri~ Đăng nhập để theo dõi thu chi & tài sản nhé ♡' : 'Tạo tài khoản mới để bắt đầu cuộc phiêu lưu ✧'}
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
          <p className="text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/60 rounded-2xl px-3 py-2 border border-red-100 dark:border-red-900/50">
            {error}
          </p>
        )}

        <button type="submit" disabled={loading} className="btn-primary w-full">
          {loading ? 'Đang xử lý... (｡•̀ᴗ-)✧' : mode === 'signin' ? 'Đăng nhập' : 'Đăng ký'}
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
