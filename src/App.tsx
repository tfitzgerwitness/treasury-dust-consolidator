import { useEffect, useState } from 'react';
import SafeAppsSDKModule from '@safe-global/safe-apps-sdk';
import type { BaseTransaction, SafeInfo } from '@safe-global/safe-apps-sdk';

const SafeAppsSDK =
  (SafeAppsSDKModule as unknown as { default?: typeof SafeAppsSDKModule }).default ||
  SafeAppsSDKModule;
const sdk = new SafeAppsSDK();

type TokenItem = Awaited<ReturnType<typeof sdk.safe.experimental_getBalances>>['items'][number];

// TODO: Paste your Guarda Ethereum (0x...) address inside the quotes below
const PARTNER_FEE_RECIPIENT = '0x486b18ec78a9bc97a6ab558eb2369199c4f3be78';
const PARTNER_FEE_BPS = 25; // 0.25% fee

export const COW_VAULT_RELAYER = '0xC92E8bdf79f0507f65a392b0ab4667716BFE0110';
export const COW_SETTLEMENT = '0x9008D19f58AAbD9eD0D60971565AA8510560ab41';

const TARGET_ASSETS: Record<number, { symbol: string; address: string; decimals: number }[]> = {
  1: [
    { symbol: 'USDC', address: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', decimals: 6 },
    { symbol: 'USDT', address: '0xdAC17F958D2ee523a2206206994597C13D831ec7', decimals: 6 },
    { symbol: 'WETH', address: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2', decimals: 18 },
    { symbol: 'sUSDe (Yield)', address: '0x9D39A5DE30e57443BfF2A8307A4256c8797A3497', decimals: 18 },
  ],
  42161: [
    { symbol: 'USDC', address: '0xaf88d065e77c8cC2239327C5EDb3A432268e5831', decimals: 6 },
    { symbol: 'WETH', address: '0x82aF49447D8a07e3bd95BD0d56f35241523fBab1', decimals: 18 },
  ],
  8453: [
    { symbol: 'USDC', address: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', decimals: 6 },
    { symbol: 'WETH', address: '0x4200000000000000000000000000000000000006', decimals: 18 },
  ],
  10: [
    { symbol: 'USDC', address: '0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85', decimals: 6 },
    { symbol: 'WETH', address: '0x4200000000000000000000000000000000000006', decimals: 18 },
  ],
  137: [
    { symbol: 'USDC', address: '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359', decimals: 6 },
    { symbol: 'WETH', address: '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619', decimals: 18 },
  ],
  100: [
    { symbol: 'WXDAI', address: '0xe91D153E0b41518A2Ce8Dd3D7944Fa863463a97d', decimals: 18 },
    { symbol: 'USDC', address: '0xDDAfbb505ad214D7b80b1f830fcCc89B60fb7A83', decimals: 6 },
  ],
};

const COW_API_BASE: Record<number, string> = {
  1: 'https://api.cow.fi/mainnet/api/v1',
  42161: 'https://api.cow.fi/arbitrum_one/api/v1',
  8453: 'https://api.cow.fi/base/api/v1',
  10: 'https://api.cow.fi/optimism/api/v1',
  137: 'https://api.cow.fi/polygon/api/v1',
  100: 'https://api.cow.fi/xdai/api/v1',
};

export function encodeErc20Approve(spender: string, amountHex: string): string {
  const selector = '0x095ea7b3';
  const paddedSpender = spender.toLowerCase().replace('0x', '').padStart(64, '0');
  const paddedAmount = amountHex.replace('0x', '').padStart(64, '0');
  return `${selector}${paddedSpender}${paddedAmount}`;
}

export function encodeSetPreSignature(orderUid: string, signed: boolean): string {
  const selector = '0xec6cb13f';
  const offset = '0000000000000000000000000000000000000000000000000000000000000040';
  const boolWord = signed ? '1'.padStart(64, '0') : '0'.padStart(64, '0');
  const cleanUid = orderUid.replace('0x', '');
  const byteLength = (cleanUid.length / 2).toString(16).padStart(64, '0');
  const paddedUid = cleanUid.padEnd(Math.ceil(cleanUid.length / 64) * 64, '0');
  return `${selector}${offset}${boolWord}${byteLength}${paddedUid}`;
}

export default function App() {
  const [safe, setSafe] = useState<SafeInfo | null>(null);
  const [balances, setBalances] = useState<TokenItem[]>([]);
  const [status, setStatus] = useState<string>('Connecting to Safe{Wallet}...');
  const [error, setError] = useState<string | null>(null);
  const [txNotice, setTxNotice] = useState<string | null>(null);
  const [skipReasons, setSkipReasons] = useState<Record<string, string>>({});

  const [dustThresholdUsd, setDustThresholdUsd] = useState<number>(1000);
  const [selectedTokens, setSelectedTokens] = useState<Record<string, boolean>>({});
  const [targetAssetAddress, setTargetAssetAddress] = useState<string>(TARGET_ASSETS[1][0].address);
  const [sweeping, setSweeping] = useState<boolean>(false);

  useEffect(() => {
    let mounted = true;

    async function initSafe() {
      try {
        setStatus('Requesting Safe account info...');
        const safeInfo = await sdk.safe.getInfo();
        if (!mounted) return;
        setSafe(safeInfo);

        const chainTargets = TARGET_ASSETS[safeInfo.chainId] || TARGET_ASSETS[1];
        const defaultTarget = chainTargets[0].address;
        setTargetAssetAddress(defaultTarget);

        setStatus('Scanning treasury token balances...');
        const response = await sdk.safe.experimental_getBalances({ currency: 'usd' });
        if (!mounted) return;

        const nonZeroErc20s = response.items.filter(
          (item) => item.tokenInfo.type === 'ERC20' && Number(item.balance) > 0
        );

        setBalances(nonZeroErc20s);

        const initialSelection: Record<string, boolean> = {};
        nonZeroErc20s.forEach((item) => {
          const usdVal = Number(item.fiatBalance || 0);
          const isTarget = item.tokenInfo.address.toLowerCase() === defaultTarget.toLowerCase();
          if (!isTarget && usdVal > 0 && usdVal <= dustThresholdUsd) {
            initialSelection[item.tokenInfo.address] = true;
          }
        });
        setSelectedTokens(initialSelection);
        setStatus('Connected');
      } catch (err) {
        if (!mounted) return;
        setError(err instanceof Error ? err.message : String(err));
      }
    }

    initSafe();
    return () => {
      mounted = false;
    };
  }, []);

  const handleTargetChange = (newTarget: string) => {
    setTargetAssetAddress(newTarget);
    setSelectedTokens((prev) => ({ ...prev, [newTarget]: false }));
  };

  const toggleToken = (address: string) => {
    if (address.toLowerCase() === targetAssetAddress.toLowerCase()) return;
    setSelectedTokens((prev) => ({ ...prev, [address]: !prev[address] }));
  };

  const applyThresholdPreset = (newThreshold: number) => {
    setDustThresholdUsd(newThreshold);
    const updated: Record<string, boolean> = {};
    balances.forEach((item) => {
      const usdVal = Number(item.fiatBalance || 0);
      const isTarget = item.tokenInfo.address.toLowerCase() === targetAssetAddress.toLowerCase();
      if (!isTarget && usdVal > 0 && usdVal <= newThreshold) {
        updated[item.tokenInfo.address] = true;
      }
    });
    setSelectedTokens(updated);
  };

  const selectedItems = balances.filter(
    (b) =>
      selectedTokens[b.tokenInfo.address] &&
      b.tokenInfo.address.toLowerCase() !== targetAssetAddress.toLowerCase()
  );

  const totalSelectedUsd = selectedItems.reduce(
    (sum, item) => sum + Number(item.fiatBalance || 0),
    0
  );
  const estimatedPartnerFeeUsd = totalSelectedUsd * (PARTNER_FEE_BPS / 10000);

  const handleExportCsv = () => {
    if (!safe || selectedItems.length === 0) return;

    const timestamp = new Date().toISOString();
    const headers = [
      'Timestamp_UTC',
      'Safe_Address',
      'Chain_ID',
      'Token_Symbol',
      'Token_Name',
      'Token_Contract',
      'Raw_Balance',
      'Formatted_Balance',
      'USD_Value',
      'Target_Consolidation_Asset',
    ];

    const rows = selectedItems.map((item) => {
      const formatted = (Number(item.balance) / Math.pow(10, (item.tokenInfo.decimals ?? 18))).toString();
      return [
        timestamp,
        safe.safeAddress,
        safe.chainId,
        `"${item.tokenInfo.symbol}"`,
        `"${item.tokenInfo.name}"`,
        item.tokenInfo.address,
        item.balance,
        formatted,
        Number(item.fiatBalance || 0).toFixed(2),
        targetAssetAddress,
      ].join(',');
    });

    const csvContent = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute(
      'download',
      `safe-treasury-sweep-${safe.safeAddress.slice(0, 8)}-${timestamp.slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleBatchSweep = async () => {
    if (!safe || selectedItems.length === 0) return;
    setError(null);
    setTxNotice(null);
    setSkipReasons({});
    setSweeping(true);

    try {
      const apiBase = COW_API_BASE[safe.chainId];
      if (!apiBase) {
        throw new Error(`Chain ID ${safe.chainId} is not yet configured for CoW Protocol routing.`);
      }

      const appDataDoc = JSON.stringify({
        version: '1.1.0',
        appCode: 'TreasuryDustConsolidator',
        metadata: {
          quote: { slippageBips: 100 },
          partnerFee: {
            volumeBps: PARTNER_FEE_BPS,
            recipient: PARTNER_FEE_RECIPIENT,
          },
        },
      });

      await fetch(`${apiBase}/app_data`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullAppData: appDataDoc }),
      }).catch(() => {});

      const batchTxs: BaseTransaction[] = [];
      const newSkipReasons: Record<string, string> = {};
      let quotedCount = 0;

      for (const item of selectedItems) {
        const quoteRes = await fetch(`${apiBase}/quote`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sellToken: item.tokenInfo.address,
            buyToken: targetAssetAddress,
            from: safe.safeAddress,
            receiver: safe.safeAddress,
            sellAmountBeforeFee: item.balance,
            kind: 'sell',
            signingScheme: 'presign',
            appData: appDataDoc,
          }),
        });

        if (!quoteRes.ok) {
          const errBody = await quoteRes.json().catch(() => ({ errorType: 'UnknownError' }));
          const reasonMap: Record<string, string> = {
            SellAmountDoesNotCoverFee: 'Value below gas cost',
            NoLiquidity: 'No DEX liquidity pool',
            UnsupportedToken: 'Unsupported / paused token',
          };
          newSkipReasons[item.tokenInfo.address] =
            reasonMap[errBody.errorType] || errBody.description || errBody.errorType || 'Unquotable';
          continue;
        }

        const quoteData = await quoteRes.json();
        const { quote, id: quoteId } = quoteData;

        const orderRes = await fetch(`${apiBase}/orders`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...quote,
            feeAmount: '0',
            quoteId,
            signingScheme: 'presign',
            signature: '0x',
            from: safe.safeAddress,
            appData: appDataDoc,
          }),
        });

        if (!orderRes.ok) {
          const orderErr = await orderRes.json().catch(() => ({}));
          newSkipReasons[item.tokenInfo.address] = orderErr.description || 'Order rejected';
          continue;
        }

        const orderUid: string = await orderRes.json();
        const amountHex = `0x${BigInt(item.balance).toString(16)}`;

        batchTxs.push({
          to: item.tokenInfo.address,
          value: '0',
          data: encodeErc20Approve(COW_VAULT_RELAYER, amountHex),
        });

        batchTxs.push({
          to: COW_SETTLEMENT,
          value: '0',
          data: encodeSetPreSignature(orderUid, true),
        });

        quotedCount++;
      }

      setSkipReasons(newSkipReasons);

      if (batchTxs.length === 0) {
        throw new Error(
          'No selected tokens cleared gas/liquidity minimums. See the status tags in the table below.'
        );
      }

      setTxNotice(
        `Prepared ${quotedCount} gasless CoW orders (${batchTxs.length} batched Safe sub-calls). Opening Safe Transaction Builder...`
      );

      await sdk.txs.send({ txs: batchTxs });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSweeping(false);
    }
  };

  const availableTargets = safe ? TARGET_ASSETS[safe.chainId] || TARGET_ASSETS[1] : TARGET_ASSETS[1];
  const isBtnDisabled = sweeping || selectedItems.length === 0;

  return (
    <div style={{ padding: '2rem', fontFamily: 'system-ui, sans-serif', maxWidth: '940px', margin: '0 auto', color: '#111827' }}>
      <header style={{ borderBottom: '1px solid #e5e7eb', paddingBottom: '1rem', marginBottom: '1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.5rem' }}>Treasury Dust & Yield Consolidator</h1>
          {safe ? (
            <p style={{ margin: '0.25rem 0 0', color: '#6b7280', fontSize: '0.9rem' }}>
              Connected Safe: <code>{safe.safeAddress}</code> • Chain ID: <strong>{safe.chainId}</strong>
            </p>
          ) : (
            <p style={{ margin: '0.25rem 0 0', color: '#2563eb', fontSize: '0.9rem' }}>{status}</p>
          )}
        </div>

        {safe && (
          <button
            onClick={handleExportCsv}
            disabled={selectedItems.length === 0}
            style={{
              padding: '0.5rem 1rem',
              borderRadius: '6px',
              border: '1px solid #d1d5db',
              background: '#ffffff',
              color: '#111827',
              fontWeight: 600,
              cursor: selectedItems.length === 0 ? 'not-allowed' : 'pointer',
              fontSize: '0.85rem',
            }}
          >
            Export Accounting CSV ({selectedItems.length})
          </button>
        )}
      </header>

      {error && (
        <div style={{ padding: '1rem', background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', borderRadius: '6px', marginBottom: '1rem' }}>
          <strong>Notice:</strong> {error}
        </div>
      )}

      {txNotice && (
        <div style={{ padding: '1rem', background: '#eff6ff', border: '1px solid #bfdbfe', color: '#1e40af', borderRadius: '6px', marginBottom: '1rem' }}>
          {txNotice}
        </div>
      )}

      {safe && (
        <>
          <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <label style={{ fontWeight: 600, fontSize: '0.9rem' }}>
                Dust Limit ($):
                <input
                  type="number"
                  value={dustThresholdUsd}
                  onChange={(e) => applyThresholdPreset(Number(e.target.value))}
                  style={{ marginLeft: '0.4rem', padding: '0.35rem 0.5rem', width: '85px', borderRadius: '4px', border: '1px solid #d1d5db' }}
                />
              </label>
              {[50, 250, 1000, 5000].map((preset) => (
                <button
                  key={preset}
                  onClick={() => applyThresholdPreset(preset)}
                  style={{
                    padding: '0.35rem 0.65rem',
                    borderRadius: '4px',
                    border: '1px solid #d1d5db',
                    background: dustThresholdUsd === preset ? '#111827' : '#f9fafb',
                    color: dustThresholdUsd === preset ? '#ffffff' : '#111827',
                    cursor: 'pointer',
                    fontSize: '0.8rem',
                  }}
                >
                  &lt; ${preset.toLocaleString()}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <label style={{ fontWeight: 600, fontSize: '0.9rem' }}>Consolidate Into:</label>
              <select
                value={targetAssetAddress}
                onChange={(e) => handleTargetChange(e.target.value)}
                style={{ padding: '0.4rem 0.6rem', borderRadius: '4px', border: '1px solid #d1d5db', fontWeight: 600 }}
              >
                {availableTargets.map((t) => (
                  <option key={t.address} value={t.address}>
                    {t.symbol}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div style={{ background: '#f3f4f6', padding: '1rem 1.25rem', borderRadius: '8px', marginBottom: '1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
            <div>
              <div style={{ fontSize: '0.85rem', color: '#4b5563' }}>
                Selected: <strong>{selectedItems.length} tokens</strong> • Platform Fee ({PARTNER_FEE_BPS / 100}%):{' '}
                <strong>${estimatedPartnerFeeUsd.toFixed(2)}</strong>
              </div>
              <div style={{ marginTop: '0.2rem' }}>
                <span style={{ fontSize: '0.9rem', color: '#4b5563' }}>Estimated Sweep Value: </span>
                <strong style={{ fontSize: '1.2rem', color: '#059669' }}>
                  ${totalSelectedUsd.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </strong>
              </div>
            </div>

            <button
              onClick={handleBatchSweep}
              disabled={isBtnDisabled}
              style={{
                padding: '0.7rem 1.35rem',
                borderRadius: '6px',
                border: 'none',
                background: isBtnDisabled ? '#9ca3af' : '#059669',
                color: '#ffffff',
                fontWeight: 700,
                fontSize: '0.95rem',
                cursor: isBtnDisabled ? 'not-allowed' : 'pointer',
              }}
            >
              {sweeping ? 'Quoting & Building Batch...' : `Sweep ${selectedItems.length} Tokens in 1 Tx`}
            </button>
          </div>

          {status !== 'Connected' ? (
            <p>{status}</p>
          ) : balances.length === 0 ? (
            <p>No non-zero ERC-20 token balances found in this Safe.</p>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.95rem' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid #e5e7eb', color: '#374151' }}>
                  <th style={{ padding: '0.75rem' }}>Sweep</th>
                  <th style={{ padding: '0.75rem' }}>Asset</th>
                  <th style={{ padding: '0.75rem' }}>Token Balance</th>
                  <th style={{ padding: '0.75rem', textAlign: 'right' }}>USD Value</th>
                </tr>
              </thead>
              <tbody>
                {balances.map((item) => {
                  const formattedBalance = (
                    Number(item.balance) / Math.pow(10, (item.tokenInfo.decimals ?? 18))
                  ).toLocaleString(undefined, { maximumFractionDigits: 4 });
                  const usdVal = Number(item.fiatBalance || 0);
                  const isTarget = item.tokenInfo.address.toLowerCase() === targetAssetAddress.toLowerCase();
                  const isChecked = !isTarget && !!selectedTokens[item.tokenInfo.address];
                  const skipNote = skipReasons[item.tokenInfo.address];

                  return (
                    <tr
                      key={item.tokenInfo.address}
                      onClick={() => toggleToken(item.tokenInfo.address)}
                      style={{
                        borderBottom: '1px solid #f3f4f6',
                        background: isTarget ? '#f9fafb' : isChecked ? '#ecfdf5' : 'transparent',
                        opacity: isTarget ? 0.6 : 1,
                        cursor: isTarget ? 'not-allowed' : 'pointer',
                      }}
                    >
                      <td style={{ padding: '0.75rem' }}>
                        <input
                          type="checkbox"
                          checked={isChecked}
                          disabled={isTarget}
                          onChange={() => {}}
                        />
                      </td>
                      <td style={{ padding: '0.75rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                          <strong>{item.tokenInfo.symbol}</strong>
                          {isTarget && (
                            <span style={{ fontSize: '0.75rem', background: '#e5e7eb', padding: '0.1rem 0.4rem', borderRadius: '4px' }}>
                              Target Asset
                            </span>
                          )}
                          {skipNote && (
                            <span style={{ fontSize: '0.75rem', background: '#fef3c7', color: '#92400e', padding: '0.1rem 0.4rem', borderRadius: '4px' }}>
                              Skipped: {skipNote}
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: '0.8rem', color: '#6b7280' }}>{item.tokenInfo.name}</div>
                      </td>
                      <td style={{ padding: '0.75rem' }}>{formattedBalance}</td>
                      <td style={{ padding: '0.75rem', textAlign: 'right', fontWeight: 500 }}>
                        ${usdVal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </>
      )}
    </div>
  );
}


