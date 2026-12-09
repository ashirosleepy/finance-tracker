import { lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import { ThemeProvider } from './context/ThemeContext'
import ProtectedRoute from './components/ProtectedRoute'
import Layout from './components/Layout'
import ErrorBoundary from './components/ErrorBoundary'
import { ToastProvider } from './components/Toast'

const Login = lazy(() => import('./pages/Login'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Transactions = lazy(() => import('./pages/Transactions'))
const Accounts = lazy(() => import('./pages/Accounts'))
const Debts = lazy(() => import('./pages/Debts'))
const CreditCards = lazy(() => import('./pages/CreditCards'))
const BuyNowPayLater = lazy(() => import('./pages/BuyNowPayLater'))
const Installments = lazy(() => import('./pages/Installments'))
const RecurringPayments = lazy(() => import('./pages/RecurringPayments'))
const Savings = lazy(() => import('./pages/Savings'))
const Budgets = lazy(() => import('./pages/Budgets'))
const Reports = lazy(() => import('./pages/Reports'))
const Settings = lazy(() => import('./pages/Settings'))

function PageFallback() {
  return (
    <div className="flex items-center justify-center py-16 text-sm font-bold text-brand-400 animate-pulse">
      Đang tải... ✧
    </div>
  )
}

export default function App() {
  return (
    <ErrorBoundary fullScreen>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <BrowserRouter basename="/finance-tracker/">
              <Suspense fallback={<PageFallback />}>
                <Routes>
                  <Route path="/login" element={<Login />} />
                  <Route
                    path="/"
                    element={
                      <ProtectedRoute>
                        <Layout />
                      </ProtectedRoute>
                    }
                  >
                    <Route index element={<Navigate to="transactions" replace />} />
                    <Route path="dashboard" element={<Dashboard />} />
                    <Route path="transactions" element={<Transactions />} />
                    <Route path="accounts" element={<Accounts />} />
                    <Route path="debts" element={<Debts />} />
                    <Route path="credit-cards" element={<CreditCards />} />
                    <Route path="bnpl" element={<BuyNowPayLater />} />
                    <Route path="installments" element={<Installments />} />
                    <Route path="recurring" element={<RecurringPayments />} />
                    <Route path="savings" element={<Savings />} />
                    <Route path="budgets" element={<Budgets />} />
                    <Route path="reports" element={<Reports />} />
                    <Route path="settings" element={<Settings />} />
                  </Route>
                </Routes>
              </Suspense>
            </BrowserRouter>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </ErrorBoundary>
  )
}
