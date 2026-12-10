import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { scanResultToPrefill, sanitizeLocalDateTime } from '../src/lib/receiptScan.js'

const NOW = new Date(2026, 11, 10, 16, 0) // 10/12/2026 16:00 giờ máy
const accounts = [
  { id: 'acc-vcb', name: 'Vietcombank', type: 'bank', is_active: true },
  { id: 'acc-momo', name: 'MoMo', type: 'ewallet', is_active: true },
  { id: 'acc-old', name: 'Thẻ cũ', type: 'bank', is_active: false },
]
const categories = [
  { id: 'cat-food', name: 'Ăn uống', kind: 'expense' },
  { id: 'cat-salary', name: 'Lương', kind: 'income' },
]

describe('scanResultToPrefill', () => {
  it('chi tiêu: điền tài khoản nguồn, danh mục chi, ngày trên hóa đơn', () => {
    const p = scanResultToPrefill({
      is_transaction: true, type: 'expense', amount: 55000, occurred_at: '2026-12-09T08:15',
      description: 'Highlands Coffee', counterparty: null, category_id: 'cat-food', account_id: 'acc-momo', confidence: 'high',
    }, { accounts, categories }, NOW)
    assert.equal(p.type, 'expense')
    assert.equal(p.amount, 55000)
    assert.equal(p.from_account_id, 'acc-momo')
    assert.equal(p.to_account_id, '')
    assert.equal(p.category_id, 'cat-food')
    assert.equal(p.occurred_at, '2026-12-09T08:15')
    assert.equal(p.description, 'Highlands Coffee')
    assert.equal(p.source, 'scan')
  })

  it('thu nhập: điền tài khoản nhận', () => {
    const p = scanResultToPrefill({
      is_transaction: true, type: 'income', amount: 12000000, occurred_at: null,
      description: '', counterparty: 'CONG TY ABC', category_id: 'cat-salary', account_id: 'acc-vcb', confidence: 'medium',
    }, { accounts, categories }, NOW)
    assert.equal(p.to_account_id, 'acc-vcb')
    assert.equal(p.from_account_id, '')
    assert.equal(p.occurred_at, null)
    assert.equal(p.description, 'CONG TY ABC')
  })

  it('bỏ id bịa, id sai loại danh mục và tài khoản đã ngừng dùng', () => {
    const p = scanResultToPrefill({
      is_transaction: true, type: 'expense', amount: 10000, occurred_at: null,
      description: 'x', counterparty: null, category_id: 'cat-salary', account_id: 'acc-old', confidence: 'low',
    }, { accounts, categories }, NOW)
    assert.equal(p.category_id, '')
    assert.equal(p.from_account_id, '')
    const q = scanResultToPrefill({ is_transaction: true, type: 'expense', amount: 1, category_id: 'nope', account_id: 'nope' }, { accounts, categories }, NOW)
    assert.equal(q.category_id, '')
    assert.equal(q.from_account_id, '')
  })

  it('số tiền âm / chuỗi được chuẩn hóa, 0 thành null', () => {
    assert.equal(scanResultToPrefill({ type: 'expense', amount: -50000 }, {}, NOW).amount, 50000)
    assert.equal(scanResultToPrefill({ type: 'expense', amount: '75000' }, {}, NOW).amount, 75000)
    assert.equal(scanResultToPrefill({ type: 'expense', amount: 0 }, {}, NOW).amount, null)
  })

  it('không phải giao dịch -> null', () => {
    assert.equal(scanResultToPrefill({ is_transaction: false, amount: 0 }, { accounts, categories }, NOW), null)
    assert.equal(scanResultToPrefill(null), null)
  })
})

describe('sanitizeLocalDateTime', () => {
  it('nhận đúng định dạng, loại ngày không tồn tại / tương lai / quá cũ', () => {
    assert.equal(sanitizeLocalDateTime('2026-12-10T09:30', NOW), '2026-12-10T09:30')
    assert.equal(sanitizeLocalDateTime('2026-12-09T08:42:00', NOW), '2026-12-09T08:42')
    assert.equal(sanitizeLocalDateTime('2026-12-09 08:42', NOW), '2026-12-09T08:42')
    assert.equal(sanitizeLocalDateTime('2026-02-30T09:30', NOW), null)
    assert.equal(sanitizeLocalDateTime('2026-12-25T09:30', NOW), null)
    assert.equal(sanitizeLocalDateTime('2020-01-01T09:30', NOW), null)
    assert.equal(sanitizeLocalDateTime('10/12/2026', NOW), null)
    assert.equal(sanitizeLocalDateTime(null, NOW), null)
  })
})
