/** What the pool did for somebody, as Stellar's public record had it on the test network on 2026-12-26. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { contractIn } from '../address.ts'
import { asFile } from './activity.ts'
import { plain } from './plain.ts'
import { asTheirs, type Operation, rowsFrom } from './rows.ts'

const ME = 'GC5LG3XZ6BU2ZEOT5CN3KNVESCRCYLJWANXRBI747ZP72WIBXPMJU4B3'
const real: Record<string, Operation> = {
  borrow: {
    id: '27706520493895681',
    paging_token: '27706520493895681',
    type: 'invoke_host_function',
    created_at: '2026-12-26T09:44:55Z',
    transaction_hash: '806213bc2e6e2114f2ca210d71b513f48a1efe558486120d9f01374f23336fb4',
    source_account: 'GDRSYRMLMPBKVN4UPYBSNVWQ4D7CEMQ3CGHMV564IG434P6JXU3TQCO3',
    asset_balance_changes: [
      {
        asset_type: 'native',
        type: 'transfer',
        from: 'GC5LG3XZ6BU2ZEOT5CN3KNVESCRCYLJWANXRBI747ZP72WIBXPMJU4B3',
        to: 'CBLYEZ7EQKYZGWQJD4W5KBK2MDPV2AVBDL7SYNRDHP7N562XCNXHWIHJ',
        amount: '400.0000000',
      },
      {
        asset_type: 'native',
        type: 'transfer',
        from: 'CBLYEZ7EQKYZGWQJD4W5KBK2MDPV2AVBDL7SYNRDHP7N562XCNXHWIHJ',
        to: 'CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF',
        amount: '400.0000000',
      },
      {
        asset_type: 'credit_alphanum4',
        asset_code: 'USDC',
        asset_issuer: 'GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56',
        type: 'transfer',
        from: 'CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF',
        to: 'CBLYEZ7EQKYZGWQJD4W5KBK2MDPV2AVBDL7SYNRDHP7N562XCNXHWIHJ',
        amount: '50.0000000',
      },
      {
        asset_type: 'credit_alphanum4',
        asset_code: 'USDC',
        asset_issuer: 'GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56',
        type: 'transfer',
        from: 'CBLYEZ7EQKYZGWQJD4W5KBK2MDPV2AVBDL7SYNRDHP7N562XCNXHWIHJ',
        to: 'GC5LG3XZ6BU2ZEOT5CN3KNVESCRCYLJWANXRBI747ZP72WIBXPMJU4B3',
        amount: '50.0000000',
      },
    ],
    parameters: [
      { value: 'AAAAEgAAAAFXgmfkgrGTWgkfLdUFWmDfXQKhGv8sNiM7/t77VxNuew==' },
      { value: 'AAAADwAAAANydW4A' },
      {
        value:
          'AAAAEQAAAAEAAAACAAAADwAAAARtYWRlAAAAAwBibu0AAAAPAAAABnJhbmRvbQAAAAAADQAAABC8MmOOAdiWayeuXBy/DIwV',
      },
      {
        value:
          'AAAAEAAAAAEAAAACAAAAEQAAAAEAAAADAAAADwAAAARjb2luAAAAEgAAAAHXkotywnA8z+r365/0701QSlWouXn8m0UOoshCtNHOYQAAAA8AAAAFbGVhc3QAAAAAAAAKAAAAAAAAAAAAAAAAAAAAAAAAAA8AAAAEdGFrZQAAAAoAAAAAAAAAAAAAAADuaygAAAAAEQAAAAEAAAADAAAADwAAAARjb2luAAAAEgAAAAEgItVuCrpkUW9uYmBNKWIyvoZP/fuE1YYT50I8rOArKAAAAA8AAAAFbGVhc3QAAAAAAAAKAAAAAAAAAAAAAAAAHc1lAAAAAA8AAAAEdGFrZQAAAAoAAAAAAAAAAAAAAAAAAAAA',
      },
      {
        value:
          'AAAAEAAAAAEAAAABAAAAEQAAAAEAAAADAAAADwAAAARhcmdzAAAAEAAAAAEAAAAEAAAAEgAAAAFXgmfkgrGTWgkfLdUFWmDfXQKhGv8sNiM7/t77VxNuewAAABIAAAABV4Jn5IKxk1oJHy3VBVpg310CoRr/LDYjO/7e+1cTbnsAAAASAAAAAVeCZ+SCsZNaCR8t1QVaYN9dAqEa/yw2Izv+3vtXE257AAAAEAAAAAEAAAACAAAAEQAAAAEAAAADAAAADwAAAAdhZGRyZXNzAAAAABIAAAAB15KLcsJwPM/q9+uf9O9NUEpVqLl5/JtFDqLIQrTRzmEAAAAPAAAABmFtb3VudAAAAAAACgAAAAAAAAAAAAAAAO5rKAAAAAAPAAAADHJlcXVlc3RfdHlwZQAAAAMAAAACAAAAEQAAAAEAAAADAAAADwAAAAdhZGRyZXNzAAAAABIAAAABICLVbgq6ZFFvbmJgTSliMr6GT/37hNWGE+dCPKzgKygAAAAPAAAABmFtb3VudAAAAAAACgAAAAAAAAAAAAAAAB3NZQAAAAAPAAAADHJlcXVlc3RfdHlwZQAAAAMAAAAEAAAADwAAAAhjb250cmFjdAAAABIAAAABiBqPDN6w3AqtjeChlK9EkpFXvfiHkiIhITjRV4o74c4AAAAPAAAACGZ1bmN0aW9uAAAADwAAAAZzdWJtaXQAAA==',
      },
    ],
  },
  lend: {
    id: '27706529083932673',
    paging_token: '27706529083932673',
    type: 'invoke_host_function',
    created_at: '2026-12-26T09:45:05Z',
    transaction_hash: 'd2345ad552e23d236c4a65c51500c0918d0ec8165bef408a808e15e6f7f65fe7',
    source_account: 'GDP22XU3YB4KAOQDLNPZVFEV6QB6ZEGRAAQ4SIG6RV6LSR3OGFPAI3YB',
    asset_balance_changes: [
      {
        asset_type: 'credit_alphanum4',
        asset_code: 'USDC',
        asset_issuer: 'GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56',
        type: 'transfer',
        from: 'GC5LG3XZ6BU2ZEOT5CN3KNVESCRCYLJWANXRBI747ZP72WIBXPMJU4B3',
        to: 'CBLYEZ7EQKYZGWQJD4W5KBK2MDPV2AVBDL7SYNRDHP7N562XCNXHWIHJ',
        amount: '30.0000000',
      },
      {
        asset_type: 'credit_alphanum4',
        asset_code: 'USDC',
        asset_issuer: 'GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56',
        type: 'transfer',
        from: 'CBLYEZ7EQKYZGWQJD4W5KBK2MDPV2AVBDL7SYNRDHP7N562XCNXHWIHJ',
        to: 'CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF',
        amount: '30.0000000',
      },
    ],
    parameters: [
      { value: 'AAAAEgAAAAFXgmfkgrGTWgkfLdUFWmDfXQKhGv8sNiM7/t77VxNuew==' },
      { value: 'AAAADwAAAANydW4A' },
      {
        value:
          'AAAAEQAAAAEAAAACAAAADwAAAARtYWRlAAAAAwBibu8AAAAPAAAABnJhbmRvbQAAAAAADQAAABBtHAGmuUNNC8WLFlh+mYEp',
      },
      {
        value:
          'AAAAEAAAAAEAAAABAAAAEQAAAAEAAAADAAAADwAAAARjb2luAAAAEgAAAAEgItVuCrpkUW9uYmBNKWIyvoZP/fuE1YYT50I8rOArKAAAAA8AAAAFbGVhc3QAAAAAAAAKAAAAAAAAAAAAAAAAAAAAAAAAAA8AAAAEdGFrZQAAAAoAAAAAAAAAAAAAAAAR4aMA',
      },
      {
        value:
          'AAAAEAAAAAEAAAABAAAAEQAAAAEAAAADAAAADwAAAARhcmdzAAAAEAAAAAEAAAAEAAAAEgAAAAFXgmfkgrGTWgkfLdUFWmDfXQKhGv8sNiM7/t77VxNuewAAABIAAAABV4Jn5IKxk1oJHy3VBVpg310CoRr/LDYjO/7e+1cTbnsAAAASAAAAAVeCZ+SCsZNaCR8t1QVaYN9dAqEa/yw2Izv+3vtXE257AAAAEAAAAAEAAAABAAAAEQAAAAEAAAADAAAADwAAAAdhZGRyZXNzAAAAABIAAAABICLVbgq6ZFFvbmJgTSliMr6GT/37hNWGE+dCPKzgKygAAAAPAAAABmFtb3VudAAAAAAACgAAAAAAAAAAAAAAABHhowAAAAAPAAAADHJlcXVlc3RfdHlwZQAAAAMAAAAAAAAADwAAAAhjb250cmFjdAAAABIAAAABiBqPDN6w3AqtjeChlK9EkpFXvfiHkiIhITjRV4o74c4AAAAPAAAACGZ1bmN0aW9uAAAADwAAAAZzdWJtaXQAAA==',
      },
    ],
  },
  takeOut: {
    id: '27706546263797761',
    paging_token: '27706546263797761',
    type: 'invoke_host_function',
    created_at: '2026-12-26T09:45:25Z',
    transaction_hash: 'ddf91b0c60449e65dab3073c679546bfbc1088fc88a2f8ffe3c00b774b6285cf',
    source_account: 'GCLGU5IP2EVNQOXMFZ277MFIRWI4QVAEYGZZWGABNEUJX7TPDIM72T3S',
    asset_balance_changes: [
      {
        asset_type: 'credit_alphanum4',
        asset_code: 'USDC',
        asset_issuer: 'GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56',
        type: 'transfer',
        from: 'CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF',
        to: 'CBLYEZ7EQKYZGWQJD4W5KBK2MDPV2AVBDL7SYNRDHP7N562XCNXHWIHJ',
        amount: '20.0000043',
      },
      {
        asset_type: 'credit_alphanum4',
        asset_code: 'USDC',
        asset_issuer: 'GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56',
        type: 'transfer',
        from: 'CBLYEZ7EQKYZGWQJD4W5KBK2MDPV2AVBDL7SYNRDHP7N562XCNXHWIHJ',
        to: 'GC5LG3XZ6BU2ZEOT5CN3KNVESCRCYLJWANXRBI747ZP72WIBXPMJU4B3',
        amount: '20.0000043',
      },
    ],
    parameters: [
      { value: 'AAAAEgAAAAFXgmfkgrGTWgkfLdUFWmDfXQKhGv8sNiM7/t77VxNuew==' },
      { value: 'AAAADwAAAANydW4A' },
      {
        value:
          'AAAAEQAAAAEAAAACAAAADwAAAARtYWRlAAAAAwBibvMAAAAPAAAABnJhbmRvbQAAAAAADQAAABCelVb5DXRkCSEMV/l2mX6o',
      },
      {
        value:
          'AAAAEAAAAAEAAAABAAAAEQAAAAEAAAADAAAADwAAAARjb2luAAAAEgAAAAEgItVuCrpkUW9uYmBNKWIyvoZP/fuE1YYT50I8rOArKAAAAA8AAAAFbGVhc3QAAAAAAAAKAAAAAAAAAAAAAAAAC+vCGQAAAA8AAAAEdGFrZQAAAAoAAAAAAAAAAAAAAAAAAAAA',
      },
      {
        value:
          'AAAAEAAAAAEAAAABAAAAEQAAAAEAAAADAAAADwAAAARhcmdzAAAAEAAAAAEAAAAEAAAAEgAAAAFXgmfkgrGTWgkfLdUFWmDfXQKhGv8sNiM7/t77VxNuewAAABIAAAABV4Jn5IKxk1oJHy3VBVpg310CoRr/LDYjO/7e+1cTbnsAAAASAAAAAVeCZ+SCsZNaCR8t1QVaYN9dAqEa/yw2Izv+3vtXE257AAAAEAAAAAEAAAABAAAAEQAAAAEAAAADAAAADwAAAAdhZGRyZXNzAAAAABIAAAABICLVbgq6ZFFvbmJgTSliMr6GT/37hNWGE+dCPKzgKygAAAAPAAAABmFtb3VudAAAAAAACgAAABAAAAAAAAAAAAAAAAAAAAAPAAAADHJlcXVlc3RfdHlwZQAAAAMAAAABAAAADwAAAAhjb250cmFjdAAAABIAAAABiBqPDN6w3AqtjeChlK9EkpFXvfiHkiIhITjRV4o74c4AAAAPAAAACGZ1bmN0aW9uAAAADwAAAAZzdWJtaXQAAA==',
      },
    ],
  },
  putDown: {
    id: '27706554853703681',
    paging_token: '27706554853703681',
    type: 'invoke_host_function',
    created_at: '2026-12-26T09:45:35Z',
    transaction_hash: '1953bb0fee6eba3746ffb25a4889f3180ceee49ae2a47e9e476d25b013b4112e',
    source_account: 'GCVU7EEK4N327ZZPSD7525KZ4ACR23T2UKEWQZ5B773432FTCNYNKKH4',
    asset_balance_changes: [
      {
        asset_type: 'native',
        type: 'transfer',
        from: 'GC5LG3XZ6BU2ZEOT5CN3KNVESCRCYLJWANXRBI747ZP72WIBXPMJU4B3',
        to: 'CBLYEZ7EQKYZGWQJD4W5KBK2MDPV2AVBDL7SYNRDHP7N562XCNXHWIHJ',
        amount: '50.0000000',
      },
      {
        asset_type: 'native',
        type: 'transfer',
        from: 'CBLYEZ7EQKYZGWQJD4W5KBK2MDPV2AVBDL7SYNRDHP7N562XCNXHWIHJ',
        to: 'CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF',
        amount: '50.0000000',
      },
    ],
    parameters: [
      { value: 'AAAAEgAAAAFXgmfkgrGTWgkfLdUFWmDfXQKhGv8sNiM7/t77VxNuew==' },
      { value: 'AAAADwAAAANydW4A' },
      {
        value:
          'AAAAEQAAAAEAAAACAAAADwAAAARtYWRlAAAAAwBibvUAAAAPAAAABnJhbmRvbQAAAAAADQAAABBXYskLf9zcGQBHxeKzTxtc',
      },
      {
        value:
          'AAAAEAAAAAEAAAABAAAAEQAAAAEAAAADAAAADwAAAARjb2luAAAAEgAAAAHXkotywnA8z+r365/0701QSlWouXn8m0UOoshCtNHOYQAAAA8AAAAFbGVhc3QAAAAAAAAKAAAAAAAAAAAAAAAAAAAAAAAAAA8AAAAEdGFrZQAAAAoAAAAAAAAAAAAAAAAdzWUA',
      },
      {
        value:
          'AAAAEAAAAAEAAAABAAAAEQAAAAEAAAADAAAADwAAAARhcmdzAAAAEAAAAAEAAAAEAAAAEgAAAAFXgmfkgrGTWgkfLdUFWmDfXQKhGv8sNiM7/t77VxNuewAAABIAAAABV4Jn5IKxk1oJHy3VBVpg310CoRr/LDYjO/7e+1cTbnsAAAASAAAAAVeCZ+SCsZNaCR8t1QVaYN9dAqEa/yw2Izv+3vtXE257AAAAEAAAAAEAAAABAAAAEQAAAAEAAAADAAAADwAAAAdhZGRyZXNzAAAAABIAAAAB15KLcsJwPM/q9+uf9O9NUEpVqLl5/JtFDqLIQrTRzmEAAAAPAAAABmFtb3VudAAAAAAACgAAAAAAAAAAAAAAAB3NZQAAAAAPAAAADHJlcXVlc3RfdHlwZQAAAAMAAAACAAAADwAAAAhjb250cmFjdAAAABIAAAABiBqPDN6w3AqtjeChlK9EkpFXvfiHkiIhITjRV4o74c4AAAAPAAAACGZ1bmN0aW9uAAAADwAAAAZzdWJtaXQAAA==',
      },
    ],
  },
  payBack: {
    id: '27706580623572993',
    paging_token: '27706580623572993',
    type: 'invoke_host_function',
    created_at: '2026-12-26T09:46:05Z',
    transaction_hash: 'a7ec9eaf57d4df596bff7e8893f04181795e293f741dd837e54e81497e850c80',
    source_account: 'GD3YH2Q32FTF2JL2E7UOOVRA4TS6GQRKZINW7VWIDWFYGEVH75WONLZU',
    asset_balance_changes: [
      {
        asset_type: 'credit_alphanum4',
        asset_code: 'USDC',
        asset_issuer: 'GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56',
        type: 'transfer',
        from: 'GC5LG3XZ6BU2ZEOT5CN3KNVESCRCYLJWANXRBI747ZP72WIBXPMJU4B3',
        to: 'CBLYEZ7EQKYZGWQJD4W5KBK2MDPV2AVBDL7SYNRDHP7N562XCNXHWIHJ',
        amount: '50.0250323',
      },
      {
        asset_type: 'credit_alphanum4',
        asset_code: 'USDC',
        asset_issuer: 'GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56',
        type: 'transfer',
        from: 'CBLYEZ7EQKYZGWQJD4W5KBK2MDPV2AVBDL7SYNRDHP7N562XCNXHWIHJ',
        to: 'CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF',
        amount: '50.0250323',
      },
      {
        asset_type: 'credit_alphanum4',
        asset_code: 'USDC',
        asset_issuer: 'GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56',
        type: 'transfer',
        from: 'CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF',
        to: 'CBLYEZ7EQKYZGWQJD4W5KBK2MDPV2AVBDL7SYNRDHP7N562XCNXHWIHJ',
        amount: '0.0249953',
      },
      {
        asset_type: 'credit_alphanum4',
        asset_code: 'USDC',
        asset_issuer: 'GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56',
        type: 'transfer',
        from: 'CBLYEZ7EQKYZGWQJD4W5KBK2MDPV2AVBDL7SYNRDHP7N562XCNXHWIHJ',
        to: 'GC5LG3XZ6BU2ZEOT5CN3KNVESCRCYLJWANXRBI747ZP72WIBXPMJU4B3',
        amount: '0.0249953',
      },
    ],
    parameters: [
      { value: 'AAAAEgAAAAFXgmfkgrGTWgkfLdUFWmDfXQKhGv8sNiM7/t77VxNuew==' },
      { value: 'AAAADwAAAANydW4A' },
      {
        value:
          'AAAAEQAAAAEAAAACAAAADwAAAARtYWRlAAAAAwBibvsAAAAPAAAABnJhbmRvbQAAAAAADQAAABCAsOquhhyTVYNqBRzK1iMw',
      },
      {
        value:
          'AAAAEAAAAAEAAAABAAAAEQAAAAEAAAADAAAADwAAAARjb2luAAAAEgAAAAEgItVuCrpkUW9uYmBNKWIyvoZP/fuE1YYT50I8rOArKAAAAA8AAAAFbGVhc3QAAAAAAAAKAAAAAAAAAAAAAAAAAAAAAAAAAA8AAAAEdGFrZQAAAAoAAAAAAAAAAAAAAAAd0TbT',
      },
      {
        value:
          'AAAAEAAAAAEAAAABAAAAEQAAAAEAAAADAAAADwAAAARhcmdzAAAAEAAAAAEAAAAEAAAAEgAAAAFXgmfkgrGTWgkfLdUFWmDfXQKhGv8sNiM7/t77VxNuewAAABIAAAABV4Jn5IKxk1oJHy3VBVpg310CoRr/LDYjO/7e+1cTbnsAAAASAAAAAVeCZ+SCsZNaCR8t1QVaYN9dAqEa/yw2Izv+3vtXE257AAAAEAAAAAEAAAABAAAAEQAAAAEAAAADAAAADwAAAAdhZGRyZXNzAAAAABIAAAABICLVbgq6ZFFvbmJgTSliMr6GT/37hNWGE+dCPKzgKygAAAAPAAAABmFtb3VudAAAAAAACgAAAAAAAAAAAAAAAB3RNtMAAAAPAAAADHJlcXVlc3RfdHlwZQAAAAMAAAAFAAAADwAAAAhjb250cmFjdAAAABIAAAABiBqPDN6w3AqtjeChlK9EkpFXvfiHkiIhITjRV4o74c4AAAAPAAAACGZ1bmN0aW9uAAAADwAAAAZzdWJtaXQAAA==',
      },
    ],
  },
  takeBack: {
    id: '27706589213478913',
    paging_token: '27706589213478913',
    type: 'invoke_host_function',
    created_at: '2026-12-26T09:46:15Z',
    transaction_hash: 'ac22eb4fd7e89453472d99ae98b7706ba4bdda0cf00dd8ed45f8332783f0bf38',
    source_account: 'GDATPC2YWYOXAIWPA6C5Y4X3LJ7PL573MRED2E2JNMCZDIRAK2T7UO5Q',
    asset_balance_changes: [
      {
        asset_type: 'native',
        type: 'transfer',
        from: 'CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF',
        to: 'CBLYEZ7EQKYZGWQJD4W5KBK2MDPV2AVBDL7SYNRDHP7N562XCNXHWIHJ',
        amount: '400.0018772',
      },
      {
        asset_type: 'native',
        type: 'transfer',
        from: 'CBLYEZ7EQKYZGWQJD4W5KBK2MDPV2AVBDL7SYNRDHP7N562XCNXHWIHJ',
        to: 'GC5LG3XZ6BU2ZEOT5CN3KNVESCRCYLJWANXRBI747ZP72WIBXPMJU4B3',
        amount: '400.0018772',
      },
    ],
    parameters: [
      { value: 'AAAAEgAAAAFXgmfkgrGTWgkfLdUFWmDfXQKhGv8sNiM7/t77VxNuew==' },
      { value: 'AAAADwAAAANydW4A' },
      {
        value:
          'AAAAEQAAAAEAAAACAAAADwAAAARtYWRlAAAAAwBibv0AAAAPAAAABnJhbmRvbQAAAAAADQAAABAxI2HwbZLra/54/y+H7IPB',
      },
      {
        value:
          'AAAAEAAAAAEAAAABAAAAEQAAAAEAAAADAAAADwAAAARjb2luAAAAEgAAAAHXkotywnA8z+r365/0701QSlWouXn8m0UOoshCtNHOYQAAAA8AAAAFbGVhc3QAAAAAAAAKAAAAAAAAAAAAAAAA7mtoTAAAAA8AAAAEdGFrZQAAAAoAAAAAAAAAAAAAAAAAAAAA',
      },
      {
        value:
          'AAAAEAAAAAEAAAABAAAAEQAAAAEAAAADAAAADwAAAARhcmdzAAAAEAAAAAEAAAAEAAAAEgAAAAFXgmfkgrGTWgkfLdUFWmDfXQKhGv8sNiM7/t77VxNuewAAABIAAAABV4Jn5IKxk1oJHy3VBVpg310CoRr/LDYjO/7e+1cTbnsAAAASAAAAAVeCZ+SCsZNaCR8t1QVaYN9dAqEa/yw2Izv+3vtXE257AAAAEAAAAAEAAAABAAAAEQAAAAEAAAADAAAADwAAAAdhZGRyZXNzAAAAABIAAAAB15KLcsJwPM/q9+uf9O9NUEpVqLl5/JtFDqLIQrTRzmEAAAAPAAAABmFtb3VudAAAAAAACgAAABAAAAAAAAAAAAAAAAAAAAAPAAAADHJlcXVlc3RfdHlwZQAAAAMAAAADAAAADwAAAAhjb250cmFjdAAAABIAAAABiBqPDN6w3AqtjeChlK9EkpFXvfiHkiIhITjRV4o74c4AAAAPAAAACGZ1bmN0aW9uAAAADwAAAAZzdWJtaXQAAA==',
      },
    ],
  },
  collect: {
    id: '27706597803421697',
    paging_token: '27706597803421697',
    type: 'invoke_host_function',
    created_at: '2026-12-26T09:46:25Z',
    transaction_hash: '43e88ae8d4532d3ab427e16562eb43fa55c5630525cd55cf1fead2016b00827c',
    source_account: 'GDJBMQ2UDMN2XLHMXWM5VUGA4RDAD3RRPLKJWT3RYK5Z667OGNGTNT63',
    asset_balance_changes: [
      {
        asset_type: 'credit_alphanum4',
        asset_code: 'BLND',
        asset_issuer: 'GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56',
        type: 'transfer',
        from: 'CBDVWXT433PRVTUNM56C3JREF3HIZHRBA64NB2C3B2UNCKIS65ZYCLZA',
        to: 'CBLYEZ7EQKYZGWQJD4W5KBK2MDPV2AVBDL7SYNRDHP7N562XCNXHWIHJ',
        amount: '0.0015677',
      },
      {
        asset_type: 'credit_alphanum4',
        asset_code: 'BLND',
        asset_issuer: 'GATALTGTWIOT6BUDBCZM3Q4OQ4BO2COLOAZ7IYSKPLC2PMSOPPGF5V56',
        type: 'transfer',
        from: 'CBLYEZ7EQKYZGWQJD4W5KBK2MDPV2AVBDL7SYNRDHP7N562XCNXHWIHJ',
        to: 'GC5LG3XZ6BU2ZEOT5CN3KNVESCRCYLJWANXRBI747ZP72WIBXPMJU4B3',
        amount: '0.0015677',
      },
    ],
    parameters: [
      { value: 'AAAAEgAAAAFXgmfkgrGTWgkfLdUFWmDfXQKhGv8sNiM7/t77VxNuew==' },
      { value: 'AAAADwAAAANydW4A' },
      {
        value:
          'AAAAEQAAAAEAAAACAAAADwAAAARtYWRlAAAAAwBibv8AAAAPAAAABnJhbmRvbQAAAAAADQAAABA/jBetz+QJasZoe7j/zj9z',
      },
      {
        value:
          'AAAAEAAAAAEAAAABAAAAEQAAAAEAAAADAAAADwAAAARjb2luAAAAEgAAAAF1pUQbxmomigj3Ew7Yn6Y1UFf2KtXgaS3ZyX76eiDAVwAAAA8AAAAFbGVhc3QAAAAAAAAKAAAAAAAAAAAAAAAAAAA9PQAAAA8AAAAEdGFrZQAAAAoAAAAAAAAAAAAAAAAAAAAA',
      },
      {
        value:
          'AAAAEAAAAAEAAAABAAAAEQAAAAEAAAADAAAADwAAAARhcmdzAAAAEAAAAAEAAAADAAAAEgAAAAFXgmfkgrGTWgkfLdUFWmDfXQKhGv8sNiM7/t77VxNuewAAABAAAAABAAAAAgAAAAMAAAABAAAAAwAAAAYAAAASAAAAAVeCZ+SCsZNaCR8t1QVaYN9dAqEa/yw2Izv+3vtXE257AAAADwAAAAhjb250cmFjdAAAABIAAAABiBqPDN6w3AqtjeChlK9EkpFXvfiHkiIhITjRV4o74c4AAAAPAAAACGZ1bmN0aW9uAAAADwAAAAVjbGFpbQAAAA==',
      },
    ],
  },
}
const guard = contractIn(real.borrow?.parameters?.[0]?.value ?? '')
const as = (name: string, by = guard) => asTheirs(rowsFrom([real[name] as Operation], ME), by)
const said = (name: string, by = guard) =>
  as(name, by).map((r) => [
    r.does ?? r.kind,
    r.amount,
    r.coin?.code,
    r.gave && `${r.gave.amount} ${r.gave.coin.code}`,
  ])

test('each thing the pool does is one line that says which', () => {
  assert.deepEqual(said('borrow'), [['borrow', '50', 'USDC', '400 XLM']])
  assert.deepEqual(said('lend'), [['lend', '30', 'USDC', undefined]])
  assert.deepEqual(said('takeOut'), [['take-out', '20.0000043', 'USDC', undefined]])
  assert.deepEqual(said('putDown'), [['put-down', '50', 'XLM', undefined]])
  // More went in than was owed, and only what stayed there counts.
  assert.deepEqual(said('payBack'), [['pay-back', '50.000037', 'USDC', undefined]])
  assert.deepEqual(said('takeBack'), [['take-back', '400.0018772', 'XLM', undefined]])
  assert.deepEqual(said('collect'), [['collect', '0.0015677', 'BLND', undefined]])
  assert.equal(as('borrow')[0]?.who, undefined)
})

test('through anybody else’s contract it’s money that went and came', () => {
  assert.deepEqual(said('borrow', 'ANOTHER'), [
    ['sent', '400', 'XLM', undefined],
    ['received', '50', 'USDC', undefined],
  ])
  assert.deepEqual(said('lend', 'ANOTHER'), [['sent', '30', 'USDC', undefined]])
  assert.deepEqual(said('collect', 'ANOTHER'), [['received', '0.0015677', 'BLND', undefined]])
})

test('in the file for a spreadsheet, what went in has a minus', () => {
  const lines = asFile([...as('borrow'), ...as('lend')])
    .split('\r\n')
    .slice(1)
  assert.deepEqual(
    lines.map((l) => l.split(',').slice(1, 4)),
    [
      ['borrow', '50', 'USDC'],
      ['borrow', '-400', 'XLM'],
      ['lend', '-30', 'USDC'],
    ],
  )
})

test('bytes that aren’t ours are nothing, and never a crash', () => {
  const calls = real.borrow?.parameters?.[4]?.value ?? ''
  assert.equal(Array.isArray(plain(calls)), true)
  for (let n = 0; n < calls.length; n += 40) assert.equal(plain(calls.slice(0, n)), undefined)
  assert.equal(plain('AAAAEAAAAAH/////'), undefined)
  assert.equal(plain('nonsense!'), undefined)
})
