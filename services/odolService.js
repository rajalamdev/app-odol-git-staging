import { httpClient } from './httpClient'

export const getMainHeaderStats = params =>
  httpClient.get('/header/main', {
    params
  })

export const getBlueHeaderStats = params =>
  httpClient.get('/header/blue', {
    params
  })

export const getViolationTypes = (params = {}) =>
  httpClient.get('/header/violation-types-uppkb', {
    params
  })

export const getViolationsTrend = params =>
  httpClient.get('/header/violations-trend', {
    params
  })

export const getWeighingsTrend = params =>
  httpClient.get('/header/weighings-trend', {
    params
  })

export const getViolationsTrendByType = params =>
  httpClient.get('/header/violations-trend-by-type', {
    params
  })

export const getBlueTrend = params =>
  httpClient.get('/blue/trend', {
    params
  })

export const getBlueLulusByJenis = params =>
  httpClient.get('/blue/lulus-by-jenis', {
    params
  })

export const getBlueTopAreas = params =>
  httpClient.get('/blue/top-provinsi', {
    params
  })

export const getActiveUppkbLocations = (params = {}) =>
  httpClient.get('/universal-data', {
    params: {
      table: 'uppkbFull',
      is_active: 1,
      ...params
    }
  })

export const getOperationalWimPuLocations = (params = {}) =>
  httpClient.get('/universal-data', {
    params: {
      table: 'wimData',
      ...params
    }
  })

export const getActiveWimPuServiceDetails = (params = {}) =>
  httpClient.get('/header/active-services-detail', {
    params: {
      type: 'wim-pu',
      ...params
    }
  })

export const getWimUppkbLocations = (params = {}) =>
  httpClient.get('/universal-data', {
    params: {
      table: 'uppkbWimFull',
      is_active: 1,
      ...params
    }
  })

export const getProvinces = (params = {}) =>
  httpClient.get('/universal-data', {
    params: {
      table: 'rLokasiAdministratif',
      type: 'PRO',
      ...params
    }
  })

export const getFiltersByProvince = (params = {}) =>
  httpClient.get('/header/filters-by-prov', {
    params
  })

export const getAggregatedData = (params = {}, customFormula = []) => {
  const queryString = new URLSearchParams(params).toString()
  const endpoint = `/universal-data/aggregated?${queryString}`
  
  return httpClient.post(endpoint, {
    custom_formula: customFormula
  }, {
    headers: {
      'Authorization': '4b530af60cec42a4af1d7fdbe6c24498'
    }
  })
}
