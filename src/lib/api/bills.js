import { notAvailable } from './unavailable.js'

// Bills, airtime and data do not exist on the backend. Callers are removed in Part 37.
export const listCategories = notAvailable('Bill payments')
export const listProviders = notAvailable('Bill payments')
export const validateCustomer = notAvailable('Bill payments')
export const quoteBill = notAvailable('Bill payments')
export const payBill = notAvailable('Bill payments')
export const listBillBeneficiaries = notAvailable('Saved bill accounts')
export const saveBillBeneficiary = notAvailable('Saved bill accounts')
export const deleteBillBeneficiary = notAvailable('Saved bill accounts')
export const getAirtimeCatalog = notAvailable('Airtime and data')
export const purchaseAirtime = notAvailable('Airtime and data')
