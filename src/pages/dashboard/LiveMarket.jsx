// src/LiveMarket.jsx
import React, { useState, useEffect, useRef } from 'react';
import { Search, ChevronDown, ArrowDown, Check } from 'lucide-react';
import DashboardLayout from '../../components/DashboardLayout';
import Header from '../../components/Header';
import API_BASE_URL from '../../config';
import { useTrading } from '../../context/TradingContext';
import ExchangeFilter from '../../components/ExchangeFilter';

// --- 1. CONFIGURATION & DATA ---

// Exchange list moved below

const MARKETS = [
    { id: 'USDT', name: 'USDT', balance: '0.0052569' },
    { id: 'USDC', name: 'USDC', balance: '540.20' },
    { id: 'BTC', name: 'BTC', balance: '0.000000' },
];

import { getSortedPairs } from '../../data/pairs';

// Full Pair List
const PAIRS_DATA = getSortedPairs().map(p => {
    const [base, quote] = p.split('/');
    return {
        label: p,
        value: `${base}${quote}`,
        base: base,
        quote: quote
    };
});

const EXCHANGES = [
    { name: 'Binance', logo: '/exchanges_svg/binance.svg', id: 'binance', takerFee: 0.1, makerFee: 0.1 },
    { name: 'OKX', logo: '/exchanges_svg/okx.svg', id: 'okx', takerFee: 0.05, makerFee: 0.02 },
    { name: 'Bybit', logo: '/exchanges_svg/Bybit.svg', id: 'bybit', takerFee: 0.06, makerFee: 0.01 },
    { name: 'Coinbase', logo: '/exchanges_svg/CoinBase.svg', id: 'coinbase', takerFee: 0.6, makerFee: 0.4 },
    { name: 'Kraken', logo: '/exchanges_svg/Kraken.svg', id: 'kraken', takerFee: 0.26, makerFee: 0.16 },
    { name: 'KuCoin', logo: '/exchanges_svg/KuCoin.svg', id: 'kucoin', takerFee: 0.1, makerFee: 0.1 },
    { name: 'Bitget', logo: '/exchanges_svg/Bitget.svg', id: 'bitget', takerFee: 0.06, makerFee: 0.02 },
    { name: 'Gate.io', logo: '/exchanges_svg/Gate.svg', id: 'gateio', takerFee: 0.2, makerFee: 0.2 },
];

// --- 2. COMPONENTS ---

import TradingViewWidget from '../../components/TradingViewWidget';

// ... (TradingViewWidget definition removed)


const CoinLogo = ({ symbol }) => {
    const [error, setError] = useState(false);

    // Reset error when symbol changes (though key usually handles this)
    useEffect(() => {
        setError(false);
    }, [symbol]);

    return error ? (
        <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-[10px] font-bold text-gray-400">
            {symbol[0]}
        </div>
    ) : (
        <img
            src={`https://assets.coincap.io/assets/icons/${symbol.toLowerCase()}@2x.png`}
            alt={symbol}
            className="w-8 h-8 rounded-full"
            onError={() => setError(true)}
        />
    );
};

const TickerTape = ({ pairs, selectedPair, onSelectPair }) => {
    // Mock 24h change data
    const getChange = (base) => {
        const changes = { 'BTC': 4.6, 'ETH': 1.35, 'SOL': -2.1, 'ADA': 1.6, 'NEAR': 4.4, 'GUS': 0.3, 'AVE': 1.32, 'XTZ': 0.15, 'XRP': -0.5 };
        return changes[base] || 0.5;
    };

    return (
        <div className="flex gap-4 overflow-x-auto pb-4 no-scrollbar mb-4">
            {pairs.slice(0, 10).map(p => {
                const change = getChange(p.base);
                const isPositive = change >= 0;
                return (
                    <div
                        key={p.value}
                        onClick={() => onSelectPair(p)}
                        className={`
                            flex items-center gap-3 px-4 py-3 rounded-full border cursor-pointer min-w-[200px] transition-all
                            ${selectedPair.value === p.value
                                ? 'bg-[#131B1F] border-[#00FF9D]/50'
                                : 'bg-[#0A1014] border-transparent hover:border-white/10'
                            }
                        `}
                    >
                        <CoinLogo symbol={p.base} />
                        <div className="flex flex-col">
                            <span className="text-xs font-bold text-white">{p.base} / USDT</span>
                        </div>
                        <div className={`ml-auto text-xs font-bold ${isPositive ? 'text-[#00FF9D]' : 'text-red-500'}`}>
                            {isPositive ? '▲' : '▼'} {Math.abs(change)}%
                        </div>
                    </div>
                );
            })}
        </div>
    );
};

// --- Account Mode Modal ---
const OrderBook = ({ exchange, pair }) => {
    const [orderBook, setOrderBook] = useState({ bids: [], asks: [], currentPrice: 0 });
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState('OB'); // 'OB' | 'Trades'
    const [precision, setPrecision] = useState(5);
    const precisionOptions = [5, 25, 50, 250];
    const [sizeMode, setSizeMode] = useState('base'); // 'base' (BTC) | 'quote' (USD)
    const [trades, setTrades] = useState([]); // Trades Data

    // Public Binance market data, used for recent trades and as a fallback order book
    const BINANCE_DATA_URL = 'https://data-api.binance.vision/api/v3';

    const fetchRecentTrades = async (symbol) => {
        const res = await fetch(`${BINANCE_DATA_URL}/trades?symbol=${symbol}&limit=20`);
        if (!res.ok) return [];
        const rows = await res.json();
        return rows.reverse().map(t => ({
            price: Number(t.price),
            amount: Number(t.qty),
            time: new Date(t.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
            // isBuyerMaker means the taker sold into a resting bid
            side: t.isBuyerMaker ? 'sell' : 'buy'
        }));
    };

    const fetchBinanceDepth = async (symbol) => {
        const res = await fetch(`${BINANCE_DATA_URL}/depth?symbol=${symbol}&limit=14`);
        if (!res.ok) return null;
        const data = await res.json();
        const toNum = (rows) => rows.map(([p, q]) => [Number(p), Number(q)]);
        return { bids: toNum(data.bids), asks: toNum(data.asks) };
    };

    useEffect(() => {
        const fetchOrderBook = async () => {
            setLoading(true);
            try {
                let formattedSymbol = pair;
                if (!formattedSymbol.includes('/')) {
                    const length = formattedSymbol.length;
                    formattedSymbol = formattedSymbol.substring(0, length - 4) + '/' + formattedSymbol.substring(length - 4);
                }

                const binanceSymbol = formattedSymbol.replace('/', '');
                fetchRecentTrades(binanceSymbol).then(setTrades).catch(() => setTrades([]));

                let book = null;
                const res = await fetch(`${API_BASE_URL}/user/market-data?exchange=${exchange}&symbol=${formattedSymbol}`);
                if (res.ok) {
                    const data = await res.json();
                    if (data.bids && data.bids.length > 0) book = data;
                }
                // Fall back to Binance's public order book if our backend has none
                if (!book) book = await fetchBinanceDepth(binanceSymbol);

                if (book && book.bids.length > 0 && book.asks.length > 0) {
                    setOrderBook({
                        bids: book.bids.slice(0, 14),
                        asks: book.asks.slice(0, 14).reverse(),
                        currentPrice: (book.bids[0][0] + book.asks[0][0]) / 2
                    });
                } else {
                    setOrderBook({ bids: [], asks: [], currentPrice: 0 });
                }
            } catch (err) {
                console.error("OrderBook fetch error:", err);
                setOrderBook({ bids: [], asks: [], currentPrice: 0 });
            } finally {
                setLoading(false);
            }
        };

        fetchOrderBook();
        // Optional: Poll every 5 seconds
        const interval = setInterval(fetchOrderBook, 5000);
        return () => clearInterval(interval);

    }, [exchange, pair]);

    const maxAskSize = Math.max(...orderBook.asks.map(a => a[1]), 1);
    const maxBidSize = Math.max(...orderBook.bids.map(b => b[1]), 1);

    // Buy/sell ratio from the visible order book volume
    const bidVolume = orderBook.bids.reduce((sum, b) => sum + b[1], 0);
    const askVolume = orderBook.asks.reduce((sum, a) => sum + a[1], 0);
    const buyPercentage = bidVolume + askVolume > 0 ? Math.round((bidVolume / (bidVolume + askVolume)) * 100) : 50;
    const sellPercentage = 100 - buyPercentage;

    return (
        <div className="bg-[#0A1014] border border-white/10 h-full flex flex-col overflow-hidden">
            {/* 1. Header Tabs */}
            <div className="flex items-center px-4 border-b border-white/5 bg-[#0A1014]">
                {['OB', 'Trades'].map((tab) => (
                    <button
                        key={tab}
                        onClick={() => setActiveTab(tab)}
                        className={`flex-1 py-3 text-sm font-medium transition-colors relative ${activeTab === tab ? 'text-white' : 'text-gray-500 hover:text-gray-300'}`}
                    >
                        {tab}
                        {activeTab === tab && <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-white mx-auto w-full"></div>}
                    </button>
                ))}
            </div>

            {activeTab === 'OB' ? (
                <>

                    {/* 3. Table Header */}
                    <div className="flex justify-between px-4 py-2 text-[10px] font-medium text-gray-500">
                        <span>Price (USD)</span>
                        <span
                            className="cursor-pointer hover:text-white transition-colors"
                            onClick={() => setSizeMode(prev => prev === 'base' ? 'quote' : 'base')}
                        >
                            {sizeMode === 'base' ? 'Size (BTC)' : 'Value (USD)'}
                        </span>
                    </div>

                    {/* 4. Asks (Sells) - Top Half */}
                    <div className="flex-1 overflow-y-auto custom-scrollbar flex flex-col-reverse justify-end pb-1">
                        {orderBook.asks.map((ask, i) => {
                            const widthPercent = (ask[1] / maxAskSize) * 100;
                            // Round price based on precision
                            const displayPrice = (Math.round(ask[0] / precision) * precision).toFixed(precision < 1 ? 1 : 0);

                            return (
                                <div key={i} className="flex justify-between items-center px-4 py-0.5 text-[11px] relative hover:bg-white/5 cursor-pointer group">
                                    {/* Depth Bar Background */}
                                    <div
                                        className="absolute top-0 bottom-0 right-0 bg-[#DE3E46]/20 transition-all duration-300 z-0"
                                        style={{ width: `${widthPercent}%` }}
                                    ></div>
                                    <span className="text-[#F6465D] relative z-10 font-medium">{displayPrice}</span>
                                    <span className="text-white relative z-10 font-medium">
                                        {sizeMode === 'base'
                                            ? ask[1].toFixed(5)
                                            : (ask[1] * ask[0]).toLocaleString(undefined, { maximumFractionDigits: 0 })
                                        }
                                    </span>
                                </div>
                            );
                        })}
                    </div>

                    {/* 5. Current Price Display */}
                    <div className="py-2 px-4 flex justify-between items-center relative z-20">
                        <div className="flex items-center gap-2">
                            <span className="text-2xl font-medium text-[#F6465D]">{orderBook.currentPrice.toLocaleString()}</span>
                            <ArrowDown size={16} className="text-[#F6465D]" strokeWidth={3} />
                        </div>
                        <span className="text-gray-400 text-sm font-medium">1.0</span>
                    </div>


                    {/* 6. Bids (Buys) - Bottom Half */}
                    <div className="flex-1 overflow-y-auto custom-scrollbar pt-1">
                        {orderBook.bids.map((bid, i) => {
                            const widthPercent = (bid[1] / maxBidSize) * 100;
                            const displayPrice = (Math.round(bid[0] / precision) * precision).toFixed(precision < 1 ? 1 : 0);

                            return (
                                <div key={i} className="flex justify-between items-center px-4 py-0.5 text-[11px] relative hover:bg-white/5 cursor-pointer group">
                                    {/* Depth Bar Background */}
                                    <div
                                        className="absolute top-0 bottom-0 right-0 bg-[#00FF9D]/20 transition-all duration-300 z-0"
                                        style={{ width: `${widthPercent}%` }}
                                    ></div>
                                    <span className="text-[#0ECB81] relative z-10 font-medium">{displayPrice}</span>
                                    <span className="text-white relative z-10 font-medium">
                                        {sizeMode === 'base'
                                            ? bid[1].toFixed(5)
                                            : (bid[1] * bid[0]).toLocaleString(undefined, { maximumFractionDigits: 0 })
                                        }
                                    </span>
                                </div>
                            );
                        })}
                    </div>

                    {/* 7. Buy/Sell Ratio Footer */}
                    <div className="px-4 pb-3 pt-2">
                        <div className="flex h-6 rounded overflow-hidden text-[10px] font-bold">
                            <div
                                className="bg-[#20362B] text-[#00FF9D] flex items-center px-2 gap-1 rounded-l"
                                style={{ width: `${buyPercentage}%` }}
                            >
                                <span className="border border-[#00FF9D] rounded-sm px-0.5 text-[8px] h-3 flex items-center justify-center">B</span>
                                {buyPercentage}%
                            </div>
                            <div className="bg-black w-2"></div> {/* Spacer */}
                            <div
                                className="bg-[#3A1F22] text-[#F6465D] flex items-center justify-end px-2 gap-1 rounded-r flex-1"
                            >
                                {sellPercentage}%
                                <span className="border border-[#F6465D] rounded-sm px-0.5 text-[8px] h-3 flex items-center justify-center">S</span>
                            </div>
                        </div>
                    </div>
                </>
            ) : (
                <div className="flex-1 flex flex-col">
                    <div className="grid grid-cols-3 px-4 py-3 text-[10px] font-medium text-gray-500 border-b border-white/5">
                        <span className="text-left">Price (USD)</span>
                        <span className="text-center">Amount (BTC)</span>
                        <span className="text-right">Time</span>
                    </div>
                    <div className="flex-1 overflow-y-auto custom-scrollbar">
                        {trades.map((trade, i) => (
                            <div key={i} className="grid grid-cols-3 px-4 py-1 text-[11px] hover:bg-white/5 transition-colors cursor-pointer">
                                <span className={`font-medium text-left ${trade.side === 'buy' ? 'text-[#0ECB81]' : 'text-[#F6465D]'}`}>
                                    {trade.price.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
                                </span>
                                <span className="text-white font-medium text-center">{trade.amount.toFixed(5)}</span>
                                <span className="text-gray-500 text-right">{trade.time}</span>
                            </div>
                        ))}
                    </div>
                </div>
            )
            }
        </div >
    );
};

const LiveMarketSkeleton = () => (
    <div className="flex-1 p-4 md:p-6 flex flex-col h-full overflow-hidden animate-pulse bg-black w-full pb-24 md:pb-6">
        {/* Top Bar Skeleton */}
        <div className="flex flex-col md:flex-row justify-between gap-4 mb-6">
            <div className="h-6 w-32 bg-white/5 rounded-lg"></div>
            <div className="flex gap-3">
                <div className="h-8 w-40 bg-white/5 rounded-lg"></div>
                <div className="h-8 w-48 bg-white/5 rounded-lg"></div>
            </div>
        </div>

        <div className="flex-1 grid grid-cols-12 gap-4 min-h-0">
            {/* Left Col */}
            <div className="col-span-12 lg:col-span-9 flex flex-col gap-6">
                {/* Chart Skeleton */}
                <div className="h-[420px] bg-[#0A1014] border border-white/5 rounded-xl relative">
                    <div className="absolute inset-x-0 top-0 h-10 border-b border-white/5 bg-white/5"></div>
                </div>

                {/* Table Skeleton */}
                <div className="h-[500px] bg-[#0A1014] border border-white/5 rounded-xl flex flex-col">
                    <div className="h-[60px] border-b border-white/5 bg-white/5"></div>
                    <div className="p-4 space-y-4">
                        {[1, 2, 3, 4, 5, 6, 7].map((i) => (
                            <div key={i} className="flex gap-4 items-center">
                                <div className="h-8 w-8 rounded-full bg-white/5"></div>
                                <div className="h-4 w-24 bg-white/5 rounded"></div>
                                <div className="h-4 w-full bg-white/5 rounded ml-auto"></div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>

            {/* Right Col */}
            <div className="col-span-12 lg:col-span-3 flex flex-col gap-6">
                {/* Trade Panel Skeleton */}
                <div className="h-[400px] bg-[#0A1014] border border-white/5 rounded-xl p-4 flex flex-col gap-4">
                    <div className="h-6 w-1/2 bg-white/5 rounded"></div>
                    <div className="h-10 w-full bg-white/5 rounded"></div>
                    <div className="h-10 w-full bg-white/5 rounded"></div>
                    <div className="flex-1"></div>
                    <div className="h-12 w-full bg-white/5 rounded"></div>
                </div>

                {/* Order Book Skeleton */}
                <div className="h-[500px] bg-[#0A1014] border border-white/5 rounded-xl p-4 flex flex-col gap-2">
                    <div className="h-6 w-1/3 bg-white/5 rounded mb-2"></div>
                    <div className="grid grid-cols-3 gap-2 mb-2">
                        <div className="h-3 bg-white/5 rounded"></div>
                        <div className="h-3 bg-white/5 rounded"></div>
                        <div className="h-3 bg-white/5 rounded"></div>
                    </div>
                    {[...Array(12)].map((_, i) => (
                        <div key={i} className="grid grid-cols-3 gap-2">
                            <div className="h-3 bg-white/5 rounded w-3/4"></div>
                            <div className="h-3 bg-white/5 rounded w-full"></div>
                            <div className="h-3 bg-white/5 rounded w-1/2 ml-auto"></div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    </div>
);

// --- MAIN PAGE ---

const LiveMarket = () => {
    const [user] = useState({ name: "Trader", plan: "Pro Plan Active" });

    // --- GLOBAL STATE ---
    const { exchangeFilter, setExchangeFilter, connectedExchanges, isPaperTrading } = useTrading();

    // Filter and format connected exchanges
    const filterOptions = connectedExchanges.length > 0
        ? ['ALL', ...connectedExchanges.map(e => e.exchange_name.toUpperCase().replace('_PAPER', ''))]
        : ['ALL', 'BINANCE']; // Fallback if nothing connected, or maybe specific default

    // Normalize selected exchange

    // Sync local object with global string filter
    // If 'ALL', prioritize the first connected exchange.
    const activeName = (exchangeFilter === 'ALL' && connectedExchanges.length > 0)
        ? connectedExchanges[0].exchange_name
        : exchangeFilter;

    // Normalize for matching against EXCHANGES constant
    const cleanName = activeName.replace(/_paper/i, '').toUpperCase();
    const selectedExchange = EXCHANGES.find(e => e.name.toUpperCase() === cleanName) || EXCHANGES[0];

    const [selectedMarket, setSelectedMarket] = useState(MARKETS[0]);
    const [selectedPair, setSelectedPair] = useState(PAIRS_DATA[0]);
    const [showPairDropdown, setShowPairDropdown] = useState(false);
    const [searchPairQuery, setSearchPairQuery] = useState('');
    const pairDropdownRef = useRef(null);

    // Close dropdown on outside click
    useEffect(() => {
        const handleClickOutside = (event) => {
            if (pairDropdownRef.current && !pairDropdownRef.current.contains(event.target)) {
                setShowPairDropdown(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    // Loading State
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        // Simulate initial data loading
        const timer = setTimeout(() => setIsLoading(false), 1500);
        return () => clearTimeout(timer);
    }, []);

    return (
        <DashboardLayout
            isLoading={isLoading}
            fullWidth={true}
            headerSlot={
                <ExchangeFilter
                    isLoading={isLoading}
                    options={filterOptions}
                    selected={exchangeFilter === 'ALL' ? selectedExchange.name : exchangeFilter}
                    onSelect={setExchangeFilter}
                />
            }
        >


            {isLoading ? (
                <LiveMarketSkeleton />
            ) : (
                <main className="flex-1 p-2 relative z-10 flex flex-col h-full overflow-y-auto lg:overflow-hidden w-full bg-black custom-scrollbar">


                    {/* Top Bar: Breadcrumb + Coin Selector */}
                    <div className="flex items-center gap-4 text-sm mb-2 px-2">
                        <div className="flex items-center gap-2">
                            <span className="text-gray-500 hover:text-gray-300 cursor-pointer transition-colors">Trading</span>
                            <ChevronDown size={12} className="text-gray-600 -rotate-90" />
                            <span className="text-gray-500 font-bold tracking-wide">Terminal</span>
                            <ChevronDown size={12} className="text-gray-600 -rotate-90" />
                        </div>

                        {/* Coin Selector Dropdown */}
                        <div className="relative z-50" ref={pairDropdownRef}>
                            <button
                                onClick={() => setShowPairDropdown(!showPairDropdown)}
                                className="flex items-center gap-2 text-white font-bold text-lg hover:text-gray-200 transition-colors bg-[#131B1F] border border-white/5 py-1 px-3 rounded-lg"
                            >
                                <span className="flex items-center gap-2">
                                    <CoinLogo symbol={selectedPair.base} />
                                    {selectedPair.label}
                                </span>
                                <ChevronDown size={16} className={`text-gray-400 transition-transform ${showPairDropdown ? 'rotate-180' : ''}`} />
                            </button>

                            {showPairDropdown && (
                                <div className="absolute top-full left-0 mt-2 w-64 bg-[#131B1F] border border-white/10 rounded-xl shadow-2xl overflow-hidden shadow-black/80">
                                    <div className="p-2 border-b border-white/5 bg-[#0A1014]">
                                        <div className="flex items-center gap-2 bg-black/50 border border-white/10 rounded-lg px-3 py-2">
                                            <Search size={14} className="text-gray-500" />
                                            <input
                                                type="text"
                                                placeholder="Search coin..."
                                                value={searchPairQuery}
                                                onChange={(e) => setSearchPairQuery(e.target.value)}
                                                className="bg-transparent text-white text-xs w-full outline-none placeholder-gray-600"
                                                autoFocus
                                            />
                                        </div>
                                    </div>
                                    <div className="max-h-64 overflow-y-auto custom-scrollbar">
                                        {PAIRS_DATA.filter(p => p.label.toLowerCase().includes(searchPairQuery.toLowerCase())).map((pairItem) => (
                                            <button
                                                key={pairItem.value}
                                                onClick={() => {
                                                    setSelectedPair(pairItem);
                                                    setShowPairDropdown(false);
                                                    setSearchPairQuery('');
                                                }}
                                                className={`w-full text-left px-4 py-3 text-xs font-bold transition-colors flex items-center gap-3 hover:bg-white/5 ${selectedPair.value === pairItem.value ? 'bg-white/5 text-[#00FF9D]' : 'text-gray-400'}`}
                                            >
                                                <CoinLogo symbol={pairItem.base} />
                                                {pairItem.label}
                                                {selectedPair.value === pairItem.value && <Check size={14} className="ml-auto text-[#00FF9D]" />}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* 2. MAIN FLEX LAYOUT */}
                    <div className="flex-1 flex flex-col lg:flex-row gap-2 min-h-0">

                        {/* --- Chart + Order Book --- */}
                        <div className="flex-1 flex flex-col gap-2 min-w-0">

                            {/* TOP ROW: Chart & Order Book */}
                            <div className="flex-1 flex flex-col lg:flex-row gap-2 min-h-[800px] lg:min-h-0">
                                {/* CHART SECTION (Flex-1) */}
                                <div className="flex-1 bg-[#0A1014] border border-white/10 relative overflow-hidden flex flex-col shadow-lg min-h-[400px] lg:min-h-0 shrink-0 lg:shrink">
                                    <div className="flex-1 relative">
                                        <TradingViewWidget
                                            exchange={selectedExchange.id}
                                            pair={selectedPair.value}
                                        />
                                        {/* Overlay gradient for premium feel */}
                                        <div className="absolute inset-0 pointer-events-none bg-gradient-to-t from-[#0A1014] via-transparent to-transparent opacity-20"></div>
                                    </div>
                                </div>

                                {/* ORDER BOOK SECTION */}
                                <div className="w-full lg:w-[280px] xl:w-[320px] flex flex-col gap-2 h-[500px] lg:h-full flex-shrink-0">
                                    <div className="flex-1 min-h-0 h-full">
                                        <OrderBook
                                            exchange={selectedExchange.id}
                                            pair={selectedPair.value}
                                        />
                                    </div>
                                </div>
                            </div>

                        </div>

                    </div>


                </main>
            )}
        </DashboardLayout>
    );
};

export default LiveMarket;