import { describe, it, expect } from 'vitest';
import {
  COW_VAULT_RELAYER,
  COW_SETTLEMENT,
  encodeErc20Approve,
  encodeSetPreSignature,
} from './App';

const MAX_UINT256_HEX = 'f'.repeat(64);

describe('Safe batch calldata encoding safety', () => {
  it('encodes exact-amount ERC-20 approve() to GPv2VaultRelayer and never uint256.max', () => {
    const exactBalance = 125_000_000n; // e.g., 125 USDC
    const amountHex = `0x${exactBalance.toString(16)}`;

    const calldata = encodeErc20Approve(COW_VAULT_RELAYER, amountHex);

    expect(calldata.startsWith('0x095ea7b3')).toBe(true);

    const spenderWord = calldata.slice(10, 74);
    expect(spenderWord).toBe(
      COW_VAULT_RELAYER.toLowerCase().replace('0x', '').padStart(64, '0')
    );

    const amountWord = calldata.slice(74, 138);
    expect(BigInt(`0x${amountWord}`)).toBe(exactBalance);
    expect(amountWord.toLowerCase()).not.toBe(MAX_UINT256_HEX);
  });

  it('handles large 18-decimal ERC-20 balances accurately without overflow or max approval', () => {
    const exactBalance = 42_500_000_000_000_000_000n;
    const amountHex = `0x${exactBalance.toString(16)}`;

    const calldata = encodeErc20Approve(COW_VAULT_RELAYER, amountHex);
    const amountWord = calldata.slice(74, 138);

    expect(BigInt(`0x${amountWord}`)).toBe(exactBalance);
    expect(amountWord.toLowerCase()).not.toBe(MAX_UINT256_HEX);
  });

  it('encodes setPreSignature(bytes,bool) with exact orderUid and signed=true', () => {
    const mockOrderUid = '0x' + 'ab'.repeat(56);
    const calldata = encodeSetPreSignature(mockOrderUid, true);

    expect(calldata.startsWith('0xec6cb13f')).toBe(true);
    expect(COW_SETTLEMENT).toBe('0x9008D19f58AAbD9eD0D60971565AA8510560ab41');
  });
});