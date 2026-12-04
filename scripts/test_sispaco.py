import unittest
from importSispaco import money,reconcile
from decimal import Decimal
class TestSispaco(unittest.TestCase):
    def test_lps(self):
        self.assertEqual(money('L.5,925.08'),Decimal('5925.08'))
    def test_negative(self):
        self.assertEqual(money('(L.12.05)'),Decimal('-12.05'))
    def test_empty(self):
        with self.assertRaises(ValueError):money('L.')
    def test_nonfinite(self):
        with self.assertRaises(ValueError):money('NaN')
    def test_reconciliation(self):
        s={'arithmetic_ok':True,'detail_ok':True,'period':['2026-01-01','2026-01-07'],'net_base':'100.00','net_tax':'15.00','totals':{'reported_deposit':'115.00'}}
        m={'arithmetic_ok':True,'period':s['period'],'base':'100.00','tax':'15.00'}
        x=reconcile(s,m)
        self.assertEqual(x['stage'],'liquidado');self.assertFalse(x['bank_payment_verified'])
        x=reconcile(s,{**m,'tax':'15.02','arithmetic_ok':False})
        self.assertFalse(x['reconciled']);self.assertEqual(x['delta_tax'],'0.02');self.assertEqual(x['stage'],'en_revision')
        with self.assertRaises(ValueError):reconcile(s,{**m,'period':['2026-01-08','2026-01-14']})
if __name__=='__main__':unittest.main()
