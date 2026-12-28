import { Account, Address, nativeToScVal, type rpc, type Transaction, xdr } from '@stellar/stellar-sdk'
import type { Stellar } from '../chain/stellar.ts'
import { NETWORKS, type Network } from '../config/index.ts'

export function paymentNetwork(guard: string) {
  const state = { block: 100, paid: false, error: '', simulations: 0 }
  const server = {
    getLatestLedger: async () => ({ sequence: state.block }),
    getAccount: async (owner: string) => new Account(owner, '1'),
    simulateTransaction: async (t: Transaction) => {
      state.simulations++
      if (state.error) return { error: state.error, latestLedger: state.block, events: [] }
      const op = t.operations[0]
      if (op?.type !== 'invokeHostFunction' || op.func.type !== 'hostFunctionTypeInvokeContract')
        throw new Error('Expected a contract call')
      const auth = new xdr.SorobanAuthorizationEntry({
        credentials: xdr.SorobanCredentials.sorobanCredentialsAddressV2(
          new xdr.SorobanAddressCredentials({
            address: new Address(guard).toScAddress(),
            nonce: 1n,
            signatureExpirationLedger: state.block + 24,
            signature: xdr.ScVal.scvVoid(),
          }),
        ),
        rootInvocation: new xdr.SorobanAuthorizedInvocation({
          function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(op.func.value),
          subInvocations: [],
        }),
      })
      return { latestLedger: state.block, result: { auth: [auth], retval: xdr.ScVal.scvVoid() } }
    },
    getLedgerEntries: async () => ({
      latestLedger: state.block,
      entries: state.paid
        ? [
            {
              val: {
                type: 'contractData',
                value: { val: nativeToScVal({ block: state.block }, { type: { block: ['symbol', 'u32'] } }) },
              },
            },
          ]
        : [],
    }),
    getEvents: async () => ({ events: [] }),
  } as unknown as rpc.Server
  const connect = (network: Network = NETWORKS.testnet): Stellar => ({
    network,
    ask: (question) => question(server),
  })
  return { state, connect }
}
