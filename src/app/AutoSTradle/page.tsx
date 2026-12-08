"use client";

import React, { useEffect, useState } from "react";
import {
  Activity,
  Layers,
  TrendingUp,
  TrendingDown,
  Clock,
  RefreshCcw,
  AlertCircle,
  CheckCircle2,
  Shield,
  Zap,
  ChevronRight,
  Target,
  Wallet,
  Plus,
  Pencil,
  Trash2,
  Calendar,
  ArrowUpRight,
  ArrowDownRight,
  ExternalLink,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { AutoStradle, MorningHighLow } from "@/types/autostradle";
import { AutoStradleFormModal } from "@/components/AutoStradleFormModal";
import { useAutoStraddleSocket } from "@/hooks/useAutoStraddleSocket";

export default function AutoStraddlePage() {
  const [strategies, setStrategies] = useState<AutoStradle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedStrategy, setSelectedStrategy] = useState<AutoStradle | null>(
    null,
  );
  const [highLowData, setHighLowData] = useState<
    Record<string, MorningHighLow>
  >({});
  const [highLowLoading, setHighLowLoading] = useState(false);
  const [executingId, setExecutingId] = useState<string | null>(null);
  const [activeTrades, setActiveTrades] = useState<Record<string, any>>({});
  const [activeTradesLoading, setActiveTradesLoading] = useState<
    Record<string, boolean>
  >({});

  const baseUrl =
    process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:3000";

  // Extract all token numbers for Socket subscription
  const socketTokens = React.useMemo(() => {
    const tokensSet = new Set<string>();
    strategies.forEach((strategy) => {
      if (strategy.tokenNumber) {
        tokensSet.add(String(strategy.tokenNumber));
      }
      strategy.legsData?.forEach((leg) => {
        if (leg.tokenNumber) {
          tokensSet.add(String(leg.tokenNumber));
        }
      });
    });
    return Array.from(tokensSet);
  }, [strategies]);

  // Connect to live market data socket
  const { prices, connected: socketConnected } = useAutoStraddleSocket(
    baseUrl,
    socketTokens,
  );

  // Helper to fetch live leg price matching by token number or optionType
  // const getActiveLegPrice = (strategy: AutoStradle, leg: any) => {
  //   if (leg.tokenNumber && prices[leg.tokenNumber] !== undefined) {
  //     return prices[leg.tokenNumber];
  //   }
  //   const matchingStrategyLeg = strategy.legsData?.find(
  //     (sl) =>
  //       sl.optionType === leg.optionType ||
  //       sl.tradingSymbol === leg.tradingSymbol ||
  //       sl.instrument === leg.instrument,
  //   );
  //   if (
  //     matchingStrategyLeg?.tokenNumber &&
  //     prices[matchingStrategyLeg.tokenNumber] !== undefined
  //   ) {
  //     return prices[matchingStrategyLeg.tokenNumber];
  //   }
  //   return leg.legLtp ?? leg.livePrice;
  // };

  // old working code to get last traded price form config
  // const getActiveLegPrice = (strategy: AutoStradle, leg: any) => {
  //   if (leg.tokenNumber && prices[String(leg.tokenNumber)] !== undefined) {
  //     return prices[String(leg.tokenNumber)];
  //   }
  //   const matchingStrategyLeg = strategy.legsData?.find(
  //     (sl) =>
  //       sl.optionType === leg.optionType ||
  //       sl.tradingSymbol === leg.tradingSymbol ||
  //       sl.instrument === leg.instrument,
  //   );
  //   if (
  //     matchingStrategyLeg?.tokenNumber &&
  //     prices[String(matchingStrategyLeg.tokenNumber)] !== undefined
  //   ) {
  //     return prices[String(matchingStrategyLeg.tokenNumber)];
  //   }
  //   return leg.legLtp ?? leg.livePrice;
  // };

  // Single source of truth for live price of any leg, by token number.
  // Falls back to whatever LTP value was already on the object (REST-fetched) if socket hasn't sent that token yet.
  const getLivePrice = (
    tokenNumber: string | number | undefined,
    fallback?: number | string,
  ): number | undefined => {
    if (tokenNumber !== undefined && tokenNumber !== null) {
      const live = prices[String(tokenNumber)];
      if (live !== undefined) return live;
    }
    const fallbackNum = Number(fallback);
    return isNaN(fallbackNum) ? undefined : fallbackNum;
  };

  // // Get the freshest LTP for a trade leg: prefer live socket price, fallback to last REST-polled value
  // const getLiveTradeLegLtp = (leg: any): number | undefined => {
  //   if (leg?.tokenNumber !== undefined && leg?.tokenNumber !== null) {
  //     const liveePrice = prices[String(leg.tokenNumber)];
  //     if (liveePrice !== undefined) return liveePrice;
  //   }
  //   return leg?.legLtp;
  // };

  const fetchActiveTrade = async (strategy: AutoStradle, silent = false) => {
    if (!silent)
      setActiveTradesLoading((prev) => ({ ...prev, [strategy._id]: true }));
    try {
      const queryParams = new URLSearchParams({
        strategyName: strategy.strategyName,
        tokenNumber: strategy.tokenNumber,
        exchange: strategy.exchange,
        side: strategy.side,
      }).toString();

      const response = await fetch(
        `${baseUrl}/auto-stradle/active-trades?${queryParams}`,
        {
          method: "GET",
          headers: { "Content-Type": "application/json" },
        },
      );
      if (!response.ok) {
        const errData = await response.json().catch(() => null);
        setActiveTrades((prev) => ({
          ...prev,
          [strategy._id]: {
            success: false,
            message:
              errData?.message || `No active trade found (${response.status})`,
            data: null,
          },
        }));
        return;
      }
      const resJson = await response.json();
      if (
        resJson &&
        resJson.success &&
        Array.isArray(resJson.data) &&
        resJson.data.length > 0
      ) {
        const matchingTrade = resJson.data.find(
          (item: any) =>
            item?.data &&
            String(item.data.tokenNumber) === String(strategy.tokenNumber),
        );

        if (matchingTrade) {
          const tradeData = matchingTrade.data;
          setActiveTrades((prev) => ({
            ...prev,
            [strategy._id]: {
              success: true,
              ...tradeData,
            },
          }));
        } else {
          setActiveTrades((prev) => ({
            ...prev,
            [strategy._id]: {
              success: false,
              message: "No trade running",
              data: null,
            },
          }));
        }
      } else {
        setActiveTrades((prev) => ({
          ...prev,
          [strategy._id]: {
            success: false,
            message: resJson?.message || "No trade running",
            data: null,
          },
        }));
      }
    } catch (err) {
      console.error(`Failed to fetch active trade for ${strategy._id}:`, err);
      setActiveTrades((prev) => ({
        ...prev,
        [strategy._id]: {
          success: false,
          message: "Failed to connect to active trades API",
          data: null,
        },
      }));
    } finally {
      if (!silent)
        setActiveTradesLoading((prev) => ({ ...prev, [strategy._id]: false }));
    }
  };

  const fetchData = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const response = await fetch(`${baseUrl}/strategy/auto-stradle`);
      if (!response.ok) {
        throw new Error(`Failed to fetch: ${response.statusText}`);
      }
      const data = await response.json();

      let loadedStrategies: AutoStradle[] = [];
      if (Array.isArray(data)) {
        loadedStrategies = data;
      } else if (data && typeof data === "object") {
        const possibleArray = data.strategies || data.data || [data];
        loadedStrategies = Array.isArray(possibleArray) ? possibleArray : [];
      }

      setStrategies(loadedStrategies);

      // Fetch active trades for each strategy
      if (loadedStrategies.length > 0) {
        loadedStrategies.forEach((strategy) => {
          fetchActiveTrade(strategy, silent);
        });
      }
    } catch (err: any) {
      setError(
        err.message || "An unexpected error occurred while fetching data.",
      );
    } finally {
      if (!silent) setLoading(false);
    }
  };

  const fetchMorningHighLow = async (
    exchange: string,
    token: string,
    strategyId: string,
  ) => {
    try {
      // Set start and end times for morning session (9:00 AM to 10:00 AM)
      const now = new Date();
      const start = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
        9,
        15,
        0,
      ).toISOString();
      const end = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
        9,
        45,
        0,
      ).toISOString();

      const response = await fetch(
        `${baseUrl}/auto-stradle/high-low?exchange=${exchange}&token=${token}&start=${start}&end=${end}`,
      );
      if (response.ok) {
        const data = await response.json();
        setHighLowData((prev) => ({ ...prev, [strategyId]: data }));
      }
    } catch (err) {
      console.error(`Failed to fetch high-low data for ${strategyId}:`, err);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(() => fetchData(true), 10000);
    return () => clearInterval(interval);
  }, []);

  // temp to check price feed
  // useEffect(() => {
  //   console.log(
  //     "prices keys:",
  //     Object.keys(prices),
  //     "strategy tokens:",
  //     strategies.map((s) => typeof s.tokenNumber),
  //   );
  // }, [prices, strategies]);

  //   useEffect(() => {
  //     if (strategies.length > 0) {
  //       const activeTradeInterval = setInterval(() => {
  //         strategies.forEach((strategy) => {
  //           fetchActiveTrade(strategy, true);
  //         });
  //       }, 1000);
  //       return () => clearInterval(activeTradeInterval);
  //     }
  //   }, [strategies]);

  // use effect for active trade data display starts
  // 1. Helper function to refresh all active trades silently
  const refreshAllActiveTrades = async (currentStrategies: AutoStradle[]) => {
    await Promise.all(
      currentStrategies.map((strat) => fetchActiveTrade(strat, true)),
    );
  };

  // 2. Initial fetch on component mount
  useEffect(() => {
    fetchData();
  }, []);

  // 3. Independent background polling every second
  useEffect(() => {
    if (strategies.length === 0) return;

    // Run immediately when strategies change/load
    refreshAllActiveTrades(strategies);

    // Set up the 1-second interval
    const interval = setInterval(() => {
      refreshAllActiveTrades(strategies);
    }, 1000);

    // Clean up the timer when the component unmounts
    return () => clearInterval(interval);
  }, [strategies]);

  // use effect for active trade data display ends

  useEffect(() => {
    if (strategies.length > 0) {
      // Only fetch if it's past 9:15 AM IST
      if (!isAfter915IST()) {
        console.log("Before 9:15 AM IST — skipping morning high/low fetch");
        return;
      }

      strategies.forEach((strategy) => {
        if (!highLowData[strategy._id]) {
          fetchMorningHighLow(
            strategy.exchange,
            strategy.tokenNumber,
            strategy._id,
          );
        }
      });
    }
  }, [strategies]);

  const isAfter915IST = (): boolean => {
    const now = new Date();

    // Convert current time to IST (UTC + 5:30)
    const istOffset = 5.5 * 60 * 60 * 1000; // 5hr 30min in milliseconds
    const istTime = new Date(now.getTime() + istOffset);

    const hours = istTime.getUTCHours();
    const minutes = istTime.getUTCMinutes();

    // True if time is 9:15 AM or later
    return hours > 9 || (hours === 9 && minutes >= 15);
  };

  const handleSubmit = async (data: Partial<AutoStradle>, id?: string) => {
    try {
      const method = id ? "PUT" : "POST";
      const url = id
        ? `${baseUrl}/strategy/auto-stradle/${id}`
        : `${baseUrl}/strategy/auto-stradle`;

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });

      if (!response.ok) {
        throw new Error(`Failed to ${id ? "update" : "create"} strategy`);
      }

      setIsModalOpen(false);
      fetchData(true);
    } catch (err: any) {
      alert(err.message || "Something went wrong.");
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this strategy?")) return;

    try {
      const response = await fetch(`${baseUrl}/strategy/auto-stradle/${id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        throw new Error("Failed to delete strategy");
      }

      fetchData(true);
    } catch (err: any) {
      alert(err.message || "Something went wrong.");
    }
  };

  const handleManualSquareOff = async (strategy: AutoStradle) => {
    if (!confirm("Are you sure want to close stradle manually?")) return;
    setExecutingId(strategy._id + "-square");
    try {
      const response = await fetch(`${baseUrl}/auto-stradle/execute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tokenNumber: strategy.tokenNumber,
          exchange: strategy.exchange,
        }),
      });

      if (!response.ok) {
        const errorData = await response
          .clone()
          .json()
          .catch(() => null);
        throw new Error(errorData?.message || "Manual square off failed");
      }

      alert("Straddle closed successfully!");
      fetchData(true);
    } catch (err: any) {
      alert(err.message || "Something went wrong during manual square off.");
    } finally {
      setExecutingId(null);
    }
  };

  const handleExecuteTrade = async (strategy: AutoStradle) => {
    if (
      !confirm(
        `Are you sure you want to manually execute trade for ${strategy.symbolName}?`,
      )
    )
      return;
    setExecutingId(strategy._id);
    try {
      const response = await fetch(`${baseUrl}/auto-stradle/execute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          strategyName: strategy.strategyName,
          tokenNumber: strategy.tokenNumber,
          exchange: strategy.exchange,
          side: strategy.side,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Execution failed");
      }

      alert("Trade executed successfully!");
      fetchData(true);
    } catch (err: any) {
      alert(err.message || "Something went wrong during execution.");
    } finally {
      setExecutingId(null);
    }
  };

  const openEditModal = (strategy: AutoStradle) => {
    setSelectedStrategy(strategy);
    setIsModalOpen(true);
  };

  const openAddModal = () => {
    setSelectedStrategy(null);
    setIsModalOpen(true);
  };

  if (loading && strategies.length === 0) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="relative">
            <div className="absolute inset-0 blur-xl bg-blue-500/20 animate-pulse rounded-full" />
            <RefreshCcw className="h-12 w-12 animate-spin text-blue-500 relative" />
          </div>
          <p className="text-gray-400 font-medium tracking-wide animate-pulse">
            Initializing Dashboard...
          </p>
        </div>
      </div>
    );
  }

  if (error && strategies.length === 0) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center p-6">
        <div className="rounded-3xl bg-red-500/5 p-12 border border-red-500/10 text-center max-w-lg shadow-2xl backdrop-blur-sm">
          <div className="bg-red-500/10 w-20 h-20 rounded-2xl flex items-center justify-center mx-auto mb-6 border border-red-500/20">
            <AlertCircle className="h-10 w-10 text-red-500" />
          </div>
          <h2 className="text-2xl font-bold text-red-500 mb-3">
            System Sync Failure
          </h2>
          <p className="text-gray-400 mb-8 leading-relaxed">{error}</p>
          <button
            onClick={() => fetchData()}
            className="px-8 py-3 bg-red-500 text-white rounded-2xl hover:bg-red-600 transition-all flex items-center gap-3 mx-auto font-bold shadow-lg shadow-red-500/20"
          >
            <RefreshCcw className="h-5 w-5" /> Reconnect Now
          </button>
        </div>
      </div>
    );
  }
  const formatPrice = (value: number | null | undefined) => {
    if (value === null || value === undefined) return "---";

    return Number(value).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  };

  return (
    <div className="max-w-[1400px] mx-auto space-y-8 p-4 md:p-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
      {/* Header Section */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-6 border-b border-white/5">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 text-[10px] font-black uppercase tracking-widest">
              <Zap className="h-3 w-3" /> System Operational
            </div>
            <div
              className={cn(
                "inline-flex items-center gap-2 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border transition-all duration-300",
                socketConnected
                  ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400"
                  : "bg-amber-500/10 border-amber-500/20 text-amber-400",
              )}
            >
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  socketConnected
                    ? "bg-emerald-400 animate-pulse"
                    : "bg-amber-400",
                )}
              />
              Socket: {socketConnected ? "Connected" : "Disconnected"}
            </div>
          </div>
          <h1 className="text-4xl font-black tracking-tighter text-gray-100">
            Auto Options Magic{" "}
            <span className="text-blue-500 text-3xl font-bold">Engine</span>
          </h1>
        </div>
        <div className="flex items-center gap-4">
          <button
            onClick={openAddModal}
            className="flex items-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-2xl transition-all font-bold shadow-lg shadow-blue-500/20"
          >
            <Plus className="h-5 w-5" /> Add New Straddle
          </button>
          <button
            onClick={() => fetchData()}
            className="p-4 rounded-2xl bg-white/5 border border-white/10 hover:bg-white/10 transition-all group overflow-hidden relative"
          >
            <RefreshCcw
              className={cn(
                "h-5 w-5 text-gray-400 group-hover:text-blue-400 relative",
                loading && "animate-spin",
              )}
            />
          </button>
        </div>
      </div>
      {/* Center Area ends */}

      {strategies.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-32 bg-white/[0.02] rounded-[2.5rem] border border-dashed border-white/10">
          <Layers className="h-12 w-12 text-gray-600 mb-4" />
          <h3 className="text-xl font-bold text-gray-300">
            No Strategies Found
          </h3>
          <p className="text-gray-500 text-sm">
            Automated configurations will appear here once registered.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {strategies.map((strategy) => {
            const isSell = strategy.side === "SELL";

            // Compute live parity of legs (sum of CE + PE live prices)
            // const legsParity =
            //   strategy.legsData?.reduce((sum, leg) => {
            //     const livePrice =
            //       leg.tokenNumber &&
            //       prices[String(leg.tokenNumber)] !== undefined
            //         ? prices[String(leg.tokenNumber)]
            //         : Number(leg.legLtp) || 0;
            //     return sum + (Number(livePrice) || 0);
            //   }, 0) ?? 0;

            // compute with just live price
            const legsParity =
              strategy.legsData?.reduce((sum, leg) => {
                const livePrice =
                  getLivePrice(leg.tokenNumber, leg.legLtp) ?? 0;
                return sum + livePrice;
              }, 0) ?? 0;

            return (
              <div
                key={strategy._id}
                className="group relative rounded-[2rem] bg-white/[0.03] border border-white/10 overflow-hidden hover:border-blue-500/30 transition-all duration-300 flex flex-col"
              >
                <div className="flex flex-col xl:flex-row w-full">
                  {/* LEFT SECTION: Main Identity */}
                  <div className="p-8 xl:w-80 flex-shrink-0 bg-blue-500/[0.02] border-r border-white/5 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-4">
                        <div
                          className={cn(
                            "w-12 h-12 rounded-2xl flex items-center justify-center border",
                            isSell
                              ? "bg-red-500/10 border-red-500/20 text-red-500"
                              : "bg-emerald-500/10 border-emerald-500/20 text-emerald-500",
                          )}
                        >
                          {isSell ? (
                            <TrendingDown className="h-6 w-6" />
                          ) : (
                            <TrendingUp className="h-6 w-6" />
                          )}
                        </div>
                        <div className="flex gap-2">
                          <button
                            onClick={() => handleManualSquareOff(strategy)}
                            disabled={executingId === strategy._id + "-square"}
                            title="Close Straddle Manually"
                            className={cn(
                              "p-2 rounded-xl bg-orange-500/10 border border-orange-500/20 text-orange-400 hover:bg-orange-500 hover:text-white transition-all disabled:opacity-50",
                              executingId === strategy._id + "-square" &&
                                "animate-pulse",
                            )}
                          >
                            {executingId === strategy._id + "-square" ? (
                              <RefreshCcw className="h-4 w-4 animate-spin" />
                            ) : (
                              <XCircle className="h-4 w-4" />
                            )}
                          </button>
                          <button
                            onClick={() => handleExecuteTrade(strategy)}
                            disabled={executingId === strategy._id}
                            title="Execute Manual Trade"
                            className={cn(
                              "p-2 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-400 hover:bg-blue-500 hover:text-white transition-all disabled:opacity-50",
                              executingId === strategy._id && "animate-pulse",
                            )}
                          >
                            {executingId === strategy._id ? (
                              <RefreshCcw className="h-4 w-4 animate-spin" />
                            ) : (
                              <Zap className="h-4 w-4" />
                            )}
                          </button>
                          <button
                            onClick={() => openEditModal(strategy)}
                            className="p-2 rounded-xl bg-white/5 border border-white/10 text-gray-400 hover:text-blue-400 hover:border-blue-500/30 transition-all"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => handleDelete(strategy._id)}
                            className="p-2 rounded-xl bg-white/5 border border-white/10 text-gray-400 hover:text-red-400 hover:border-red-500/30 transition-all"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                      <div>
                        <h3 className="text-2xl font-black text-gray-100 uppercase tracking-tight">
                          {strategy.symbolName}
                        </h3>
                        <div className="flex items-center gap-2 mt-1">
                          <span
                            className={cn(
                              "px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-tighter",
                              isSell
                                ? "bg-red-500/10 text-red-400"
                                : "bg-emerald-500/10 text-emerald-400",
                            )}
                          >
                            {strategy.side}
                          </span>
                          <span className="text-[10px] text-gray-500 font-bold uppercase tracking-widest">
                            {strategy.exchange}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-6 pt-6 border-t border-white/5 space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">
                          Live Price
                        </span>

                        <div className="text-right">
                          <p className="text-lg font-mono font-black text-blue-400">
                            ₹
                            {getLivePrice(
                              strategy.tokenNumber,
                              strategy.ltp,
                            )?.toLocaleString(undefined, {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            }) ?? "---"}
                          </p>
                          {(() => {
                            const ud =
                              strategy.underlyingDifference ??
                              strategy.underlying_difference ??
                              0;
                            return (
                              <div className="flex flex-col items-end mt-1 space-y-0.5">
                                <p
                                  className={cn(
                                    "text-[10px] font-mono font-bold",
                                    ud > 0
                                      ? "text-emerald-400"
                                      : ud < 0
                                        ? "text-rose-400"
                                        : "text-gray-500",
                                  )}
                                >
                                  UD: {ud > 0 ? "+" : ""}
                                  {ud.toFixed(2)}
                                </p>
                                {strategy.vwapValue != null && (
                                  <p className="text-[10px] font-mono text-purple-400 font-bold">
                                    VWAP: {strategy.vwapValue.toFixed(2)}
                                  </p>
                                )}
                                {strategy.vwapTriggerPercentage != null && (
                                  <p className="text-[10px] font-mono text-pink-400 font-bold">
                                    Trigger: {strategy.vwapTriggerPercentage}%
                                  </p>
                                )}
                                {strategy.vwapUpdatedAt != null && (
                                  <p className="text-[8px] font-mono text-gray-500">
                                    Upd:{" "}
                                    {new Date(
                                      strategy.vwapUpdatedAt,
                                    ).toLocaleTimeString()}
                                  </p>
                                )}
                              </div>
                            );
                          })()}
                        </div>
                      </div>
                      <div
                        className={cn(
                          "w-full py-2 rounded-xl text-[10px] font-black uppercase tracking-widest border text-center",
                          strategy.status === "ACTIVE"
                            ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                            : "bg-red-500/10 text-red-400 border-red-500/20",
                        )}
                      >
                        {strategy.status}
                      </div>
                    </div>
                  </div>

                  {/* CENTER SECTION: Parameters & Tech Info */}
                  <div className="flex-grow p-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 items-center border-r border-white/5 bg-black/10">
                    {/* Strategy Info */}
                    <div className="space-y-6">
                      <div>
                        <p className="text-[9px] uppercase font-black text-gray-500 tracking-[0.2em] mb-2 flex items-center gap-2">
                          <Target className="h-3 w-3" /> STRATEGY ENGINE
                        </p>
                        <p className="text-sm font-bold text-gray-100">
                          {strategy.strategyName}
                        </p>
                        <p className="text-[10px] font-mono text-gray-500 mt-1">
                          ID: {strategy._id}
                        </p>
                      </div>
                      <div>
                        <p className="text-[9px] uppercase font-black text-gray-500 tracking-[0.2em] mb-2">
                          MASTER TOKEN
                        </p>
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-white/5 border border-white/10">
                          <span className="text-xs font-mono text-blue-300">
                            {strategy.tokenNumber}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Risk & Execution */}
                    <div className="space-y-6">
                      <div>
                        <p className="text-[9px] uppercase font-black text-gray-500 tracking-[0.2em] mb-2">
                          RISK BOUNDARIES
                        </p>
                        <div className="flex items-center gap-3">
                          <div className="flex-1 px-3 py-2 rounded-xl bg-emerald-500/5 border border-emerald-500/10">
                            <p className="text-[8px] text-emerald-500/60 font-black uppercase">
                              Profit Book
                            </p>
                            <p className="text-sm font-mono text-emerald-400">
                              +{strategy.profitBookingPercentage}%
                            </p>
                          </div>
                          <div className="flex-1 px-3 py-2 rounded-xl bg-red-500/5 border border-red-500/10">
                            <p className="text-[8px] text-red-500/60 font-black uppercase">
                              Stop Loss
                            </p>
                            <p className="text-sm font-mono text-red-400">
                              -{strategy.stoplossBookingPercentage}%
                            </p>
                          </div>
                        </div>
                      </div>
                      <div>
                        <p className="text-[9px] uppercase font-black text-gray-500 tracking-[0.2em] mb-2">
                          EXECUTION PARAMS
                        </p>
                        <div className="flex flex-wrap items-center gap-4">
                          <div>
                            <p className="text-[8px] text-gray-500 font-black uppercase">
                              OTM Offset
                            </p>
                            <p className="text-lg font-black text-gray-100">
                              {strategy.otmDifference}%
                            </p>
                          </div>
                          <div className="w-px h-8 bg-white/10" />
                          <div>
                            <p className="text-[8px] text-gray-500 font-black uppercase">
                              Exit Ratio
                            </p>
                            <p className="text-sm font-mono font-black text-gray-100">
                              CE{" "}
                              {strategy.exitRatioCe ??
                                strategy.exitRatio ??
                                strategy.exit_ratio ??
                                1.75}
                              <span className="text-gray-600 mx-2">|</span>
                              PE{" "}
                              {strategy.exitRatioPe ??
                                strategy.exitRatio ??
                                strategy.exit_ratio ??
                                1.75}
                            </p>
                          </div>
                          <div className="w-px h-8 bg-white/10" />
                          <div>
                            <p className="text-[8px] text-gray-500 font-black uppercase">
                              Product
                            </p>
                            <p className="text-xs font-bold text-gray-300">
                              {strategy.productType}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Deployment & Timing */}
                    <div className="space-y-6">
                      <div>
                        <p className="text-[9px] uppercase font-black text-gray-500 tracking-[0.2em] mb-2 flex items-center gap-2">
                          <Wallet className="h-3 w-3" /> CAPITAL ALLOCATION
                        </p>
                        <p className="text-2xl font-black text-gray-100 tracking-tighter">
                          ₹{strategy.amountForLotCalEachLeg?.toLocaleString()}
                        </p>
                        <p className="text-[10px] text-gray-500 font-bold uppercase mt-1">
                          {strategy.quantityLots} LOTS PER LEG
                        </p>
                        <div className="flex items-center gap-2 mt-2 text-[9px]">
                          <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 font-bold border border-emerald-500/20">
                            CE Mult:{" "}
                            {strategy.ceAmountMultiplier ??
                              strategy.ce_amount_multiplier ??
                              1}
                            x
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-red-500/10 text-red-400 font-bold border border-red-500/20">
                            PE Mult:{" "}
                            {strategy.peAmountMultiplier ??
                              strategy.pe_amount_multiplier ??
                              1}
                            x
                          </span>
                        </div>
                      </div>
                      <div>
                        <p className="text-[9px] uppercase font-black text-gray-500 tracking-[0.2em] mb-2">
                          SYSTEM TIMESTAMPS
                        </p>
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 text-[8px] font-bold text-gray-500">
                            <Clock className="h-2.5 w-2.5" /> CREATED:{" "}
                            {new Date(strategy.createdAt).toLocaleString()}
                          </div>
                          <div className="flex items-center gap-2 text-[8px] font-bold text-blue-400/60">
                            <RefreshCcw className="h-2.5 w-2.5" /> UPDATED:{" "}
                            {new Date(strategy.updatedAt).toLocaleString()}
                          </div>
                        </div>
                      </div>
                    </div>
                    {/* Neutralize Delta Configuration */}
                    <div className="col-span-full pt-6 border-t border-white/5">
                      <div className="flex items-center justify-between mb-4">
                        <p className="text-[9px] uppercase font-black text-gray-500 tracking-[0.2em] flex items-center gap-2">
                          <Activity className="h-3 w-3" /> NEUTRALIZE DELTA
                        </p>
                        <span
                          className={cn(
                            "text-[9px] px-2 py-1 rounded-full font-black uppercase border",
                            strategy.neutralizeDeltaEnabled
                              ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                              : "bg-gray-500/10 text-gray-400 border-gray-500/20",
                          )}
                        >
                          {strategy.neutralizeDeltaEnabled
                            ? "ENABLED"
                            : "DISABLED"}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                        <div className="p-3 rounded-xl bg-white/[0.02] border border-white/5">
                          <p className="text-[8px] text-gray-500 font-black uppercase mb-1">
                            Lots / Trade
                          </p>
                          <p className="text-sm font-mono font-black text-gray-100">
                            {strategy.neutralizeLotsPerTrade ?? "---"}
                          </p>
                        </div>
                        <div className="p-3 rounded-xl bg-white/[0.02] border border-white/5 col-span-2">
                          <p className="text-[8px] text-gray-500 font-black uppercase mb-1">
                            Trigger (
                            {strategy.neutralizeTriggerDirection ?? "---"})
                          </p>
                          <p className="text-sm font-mono font-black text-blue-400">
                            CE{" "}
                            {strategy.neutralizeTriggerRatioCe ??
                              strategy.neutralizeTriggerRatio ??
                              "---"}
                            <span className="text-gray-600 mx-2">|</span>
                            PE{" "}
                            {strategy.neutralizeTriggerRatioPe ??
                              strategy.neutralizeTriggerRatio ??
                              "---"}
                          </p>
                        </div>
                        <div className="p-3 rounded-xl bg-white/[0.02] border border-white/5">
                          <p className="text-[8px] text-gray-500 font-black uppercase mb-1">
                            Check Interval
                          </p>
                          <p className="text-sm font-mono font-black text-gray-100">
                            {strategy.neutralizeCheckIntervalSec != null
                              ? `${strategy.neutralizeCheckIntervalSec}s`
                              : "---"}
                          </p>
                        </div>
                        <div className="p-3 rounded-xl bg-white/[0.02] border border-white/5">
                          <p className="text-[8px] text-gray-500 font-black uppercase mb-1">
                            Max Investment
                          </p>
                          <p className="text-sm font-mono font-black text-gray-100">
                            {strategy.neutralizeMaxInvestment != null
                              ? `₹${Number(strategy.neutralizeMaxInvestment).toLocaleString("en-IN")}`
                              : "---"}
                          </p>
                        </div>
                      </div>
                    </div>
                    {/* CE/PE LTP Ratio Exit Configuration */}
                    <div className="col-span-full pt-6 border-t border-white/5">
                      <div className="flex items-center justify-between mb-4">
                        <p className="text-[9px] uppercase font-black text-gray-500 tracking-[0.2em] flex items-center gap-2">
                          <Activity className="h-3 w-3" /> CE / PE LTP RATIO
                          EXIT
                        </p>
                        <span
                          className={cn(
                            "text-[9px] px-2 py-1 rounded-full font-black uppercase border",
                            strategy.exitOnCePeLtpRatio
                              ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                              : "bg-gray-500/10 text-gray-400 border-gray-500/20",
                          )}
                        >
                          {strategy.exitOnCePeLtpRatio ? "ENABLED" : "DISABLED"}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div className="p-3 rounded-xl bg-white/[0.02] border border-white/5">
                          <p className="text-[8px] text-gray-500 font-black uppercase mb-1">
                            Exit if ratio &gt;
                          </p>
                          <p className="text-sm font-mono font-black text-rose-300">
                            {strategy.cePeRatioUpper ?? 1.55}
                          </p>
                        </div>
                        <div className="p-3 rounded-xl bg-white/[0.02] border border-white/5">
                          <p className="text-[8px] text-gray-500 font-black uppercase mb-1">
                            Exit if ratio &lt;
                          </p>
                          <p className="text-sm font-mono font-black text-rose-300">
                            {strategy.cePeRatioLower ?? 0.66}
                          </p>
                        </div>
                      </div>
                    </div>
                    {/* Morning Session High/Low (Strategy Specific) */}
                    {highLowData[strategy._id] && (
                      <div className="col-span-full mt-6 pt-6 border-t border-white/5 grid grid-cols-2 gap-4">
                        <div className="flex items-center gap-4 p-3 rounded-2xl bg-emerald-500/5 border border-emerald-500/10">
                          <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400">
                            <ArrowUpRight className="h-4 w-4" />
                          </div>
                          <div>
                            <p className="text-[8px] font-black uppercase tracking-widest text-emerald-500/60 leading-none mb-1">
                              Morning Peak
                            </p>
                            <p className="text-sm font-black text-gray-100">
                              ₹
                              {highLowData[
                                strategy._id
                              ].highestHigh?.toLocaleString()}
                            </p>
                            <p className="text-[8px] font-mono text-gray-500 mt-1">
                              {
                                highLowData[strategy._id].highestHighTime.split(
                                  " ",
                                )[1]
                              }
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-4 p-3 rounded-2xl bg-red-500/5 border border-red-500/10">
                          <div className="p-2 rounded-xl bg-red-500/10 text-red-400">
                            <ArrowDownRight className="h-4 w-4" />
                          </div>
                          <div>
                            <p className="text-[8px] font-black uppercase tracking-widest text-red-500/60 leading-none mb-1">
                              Morning Bottom
                            </p>
                            <p className="text-sm font-black text-gray-100">
                              ₹
                              {highLowData[
                                strategy._id
                              ].lowestLow?.toLocaleString()}
                            </p>
                            <p className="text-[8px] font-mono text-gray-500 mt-1">
                              {
                                highLowData[strategy._id].lowestLowTime.split(
                                  " ",
                                )[1]
                              }
                            </p>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* RIGHT SECTION: Composition/Legs */}
                  <div className="p-8 xl:w-[450px] flex-shrink-0 bg-black/40 flex flex-col justify-center">
                    <div className="flex items-center justify-between mb-6">
                      <p className="text-[10px] font-black text-gray-400 uppercase tracking-[0.2em] flex items-center gap-2">
                        <Layers className="h-3 w-3" /> STRADDLE COMPONENTS
                      </p>
                      <span className="text-[9px] px-2 py-1 rounded bg-blue-500/10 border border-blue-500/20 text-blue-400 font-black uppercase">
                        {strategy.legs} ACTIVE LEGS
                      </span>
                    </div>
                    <div className="space-y-3">
                      {strategy.legsData?.map((leg, idx) => (
                        <div
                          key={idx}
                          className="p-4 rounded-2xl bg-white/[0.02] border border-white/5 hover:bg-white/[0.04] transition-all group/leg"
                        >
                          <div className="flex items-center justify-between mb-3">
                            <div className="flex items-center gap-2">
                              <span
                                className={cn(
                                  "text-[10px] font-black px-2 py-0.5 rounded-lg border",
                                  leg.optionType === "CE"
                                    ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                                    : "bg-red-500/10 text-red-400 border-red-500/20",
                                )}
                              >
                                {leg.optionType}
                              </span>
                              <span className="text-[10px] font-black text-gray-400 uppercase">
                                {leg.side}
                              </span>
                            </div>
                            <p className="text-[9px] text-gray-500 font-mono font-bold">
                              {leg.expiry}
                            </p>
                          </div>
                          <div className="flex items-end justify-between">
                            <div className="space-y-1">
                              <p className="text-xs font-black text-gray-200 uppercase tracking-tight truncate max-w-[180px]">
                                {leg.tradingSymbol || leg.instrument}
                              </p>
                              <p className="text-[8px] font-mono text-gray-500">
                                TOK: {leg.tokenNumber || "---"}
                              </p>
                            </div>
                            <div className="text-right">
                              <p className="text-xs font-bold text-gray-400">
                                {leg.quantityLots || strategy.quantityLots} QTY
                              </p>
                              {leg.ratio && (
                                <div className="mt-1">
                                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-blue-500/10 border border-blue-500/20 text-blue-400 font-bold">
                                    trades will be placed in this ratio:{" "}
                                    {leg.ratio}
                                  </span>
                                </div>
                              )}
                              <div className="flex items-center gap-1 justify-end text-blue-400 mt-1">
                                {/* <span className="text-[10px] font-mono font-bold">
                                  ₹
                                  {leg.tokenNumber &&
                                  prices[leg.tokenNumber] !== undefined
                                    ? prices[leg.tokenNumber]
                                    : leg.legLtp || "---"}
                                </span> */}
                                {/* <span className="text-[10px] font-mono font-bold">
                                  ₹
                                  {leg.tokenNumber &&
                                  prices[String(leg.tokenNumber)] !== undefined
                                    ? prices[String(leg.tokenNumber)]
                                    : leg.legLtp || "---"}
                                </span>
                                 */}
                                <span className="text-[10px] font-mono font-bold">
                                  ₹
                                  {getLivePrice(
                                    leg.tokenNumber,
                                    leg.legLtp,
                                  )?.toFixed(2) ?? "---"}
                                </span>
                                <ExternalLink className="h-2.5 w-2.5 opacity-0 group-hover/leg:opacity-100 transition-opacity" />
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Parity of Legs */}
                    <div className="mt-4 p-4 rounded-2xl bg-blue-500/5 border border-blue-500/10 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Layers className="h-3.5 w-3.5 text-blue-400" />
                        <span className="text-[10px] font-black text-gray-400 uppercase tracking-[0.15em]">
                          Parity of Legs (Live)
                        </span>
                      </div>
                      <span className="text-sm font-mono font-black text-blue-400">
                        ₹
                        {legsParity.toLocaleString(undefined, {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Active Trade details */}
                <div className="border-t border-white/5 bg-black/25 p-6 md:p-8">
                  {activeTradesLoading[strategy._id] &&
                  !activeTrades[strategy._id] ? (
                    <div className="flex items-center gap-2 text-xs text-gray-500 font-semibold uppercase tracking-wider">
                      <RefreshCcw className="h-3.5 w-3.5 animate-spin text-blue-500" />
                      <span>Loading active trade details...</span>
                    </div>
                  ) : (
                    (() => {
                      const trade = activeTrades[strategy._id];
                      const isActive =
                        trade &&
                        trade.success !== false &&
                        Array.isArray(trade.legsData);

                      if (isActive) {
                        const totalAvgEntry =
                          trade.legsData?.reduce(
                            (sum: number, leg: any) =>
                              sum + (Number(leg.avgEntryPrice) || 0),
                            0,
                          ) || 0;
                        // const totalLtp =
                        //   trade.legsData?.reduce(
                        //     (sum: number, leg: any) =>
                        //       sum + (Number(leg.legLtp) || 0),
                        //     0,
                        //   ) || 0;
                        const totalLtp =
                          trade.legsData?.reduce(
                            (sum: number, leg: any) =>
                              sum +
                              (getLivePrice(leg.tokenNumber, leg.legLtp) || 0),
                            0,
                          ) || 0;
                        const totalLivePrice =
                          trade.legsData?.reduce(
                            (sum: number, leg: any) =>
                              sum + (Number(leg.livePrice) || 0),
                            0,
                          ) || 0;
                        const netStraddleDiff = totalAvgEntry - totalLtp;
                        const netStraddleDiffLive =
                          totalAvgEntry - totalLivePrice;

                        const ceLeg = trade.legsData?.find(
                          (l: any) => l.optionType === "CE",
                        );
                        const peLeg = trade.legsData?.find(
                          (l: any) => l.optionType === "PE",
                        );

                        const ceLtp = ceLeg
                          ? getLivePrice(ceLeg.tokenNumber, ceLeg.legLtp)
                          : undefined;
                        const peLtp = peLeg
                          ? getLivePrice(peLeg.tokenNumber, peLeg.legLtp)
                          : undefined;

                        const ltpRatio =
                          ceLtp !== undefined &&
                          peLtp !== undefined &&
                          peLtp > 0
                            ? ceLtp / peLtp
                            : null;
                        // Ratio the backend actually uses: exit-side livePrice (bid/ask)
                        const ratioUpper = Number(
                          strategy.cePeRatioUpper ?? 1.55,
                        );
                        const ratioLower = Number(
                          strategy.cePeRatioLower ?? 0.66,
                        );
                        const ratioExitOn = !!strategy.exitOnCePeLtpRatio;

                        const ceExitPx = Number(ceLeg?.livePrice);
                        const peExitPx = Number(peLeg?.livePrice);
                        const exitSideRatio =
                          ceExitPx > 0 && peExitPx > 0
                            ? ceExitPx / peExitPx
                            : null;

                        const ratioBreached =
                          exitSideRatio !== null &&
                          (exitSideRatio > ratioUpper ||
                            exitSideRatio < ratioLower);

                        return (
                          <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
                            {/* Header info */}
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-white/5">
                              <div className="flex items-center gap-2">
                                <span className="relative flex h-2.5 w-2.5">
                                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
                                </span>
                                <h4 className="text-xs font-black text-emerald-400 uppercase tracking-widest flex items-center gap-2">
                                  Active Trade Details
                                </h4>
                                <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 font-bold uppercase">
                                  {trade.status || "ACTIVE"}
                                </span>
                                {trade.exitStatus === "EXITING" &&
                                  trade.exitReason && (
                                    <span className="text-[10px] px-2 py-0.5 rounded bg-red-500/10 border border-red-500/20 text-red-400 font-bold">
                                      {trade.exitReason}
                                    </span>
                                  )}
                              </div>
                              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
                                <div>
                                  <span className="text-gray-500 font-bold uppercase tracking-wider mr-1">
                                    Underlying:
                                  </span>
                                  <span className="text-gray-300 font-mono font-bold">
                                    {trade.symbolName}
                                  </span>
                                </div>
                                {trade.underlyingPrice?.entryPrice !==
                                  undefined &&
                                  trade.underlyingPrice?.entryPrice !==
                                    null && (
                                    <div>
                                      <span className="text-gray-500 font-bold uppercase tracking-wider mr-1">
                                        Entry Spot:
                                      </span>
                                      <span className="text-gray-300 font-mono font-bold">
                                        ₹
                                        {formatPrice(
                                          trade.underlyingPrice.entryPrice,
                                        )}
                                      </span>
                                    </div>
                                  )}
                                {trade.underlyingPrice?.livePrice !==
                                  undefined &&
                                  trade.underlyingPrice?.livePrice !== null && (
                                    <div>
                                      <span className="text-gray-500 font-bold uppercase tracking-wider mr-1">
                                        Live Spot:
                                      </span>
                                      <span className="text-blue-400 font-mono font-bold">
                                        ₹
                                        {formatPrice(
                                          trade.underlyingPrice.livePrice,
                                        )}
                                      </span>
                                    </div>
                                  )}
                              </div>
                            </div>

                            {/* Metrics Grid */}
                            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                              <div className="p-4 rounded-2xl bg-white/[0.01] border border-white/5">
                                <p className="text-[9px] uppercase font-black text-gray-500 tracking-wider mb-1">
                                  Invested Capital
                                </p>
                                <p className="text-sm font-mono font-black text-gray-200">
                                  {/* ₹{trade.investedValue?.toLocaleString()} */}
                                  ₹
                                  {Number(
                                    trade.investedValue || 0,
                                  ).toLocaleString("en-IN", {
                                    minimumFractionDigits: 2,
                                    maximumFractionDigits: 2,
                                  })}
                                </p>
                              </div>
                              <div className="p-4 rounded-2xl bg-white/[0.01] border border-white/5">
                                <p className="text-[9px] uppercase font-black text-gray-500 tracking-wider mb-1">
                                  Current Value
                                </p>
                                <p className="text-sm font-mono font-black text-gray-200">
                                  ₹
                                  {Number(trade.liveValue || 0).toLocaleString(
                                    "en-IN",
                                    {
                                      minimumFractionDigits: 2,
                                      maximumFractionDigits: 2,
                                    },
                                  )}
                                </p>
                              </div>
                              <div className="p-4 rounded-2xl bg-white/[0.01] border border-white/5">
                                <p className="text-[9px] uppercase font-black text-gray-500 tracking-wider mb-1">
                                  Total PnL
                                </p>
                                <p
                                  className={cn(
                                    "text-sm font-mono font-black",
                                    trade.totalPnL >= 0
                                      ? "text-emerald-400"
                                      : "text-rose-400",
                                  )}
                                >
                                  {trade.totalPnL >= 0 ? "+" : ""}₹
                                  {trade.totalPnL?.toLocaleString(undefined, {
                                    minimumFractionDigits: 2,
                                    maximumFractionDigits: 2,
                                  })}
                                </p>
                              </div>
                              <div className="p-4 rounded-2xl bg-white/[0.01] border border-white/5">
                                <p className="text-[9px] uppercase font-black text-gray-500 tracking-wider mb-1">
                                  PnL %
                                </p>
                                <p
                                  className={cn(
                                    "text-sm font-mono font-black",
                                    trade.totalPnLPercentage >= 0
                                      ? "text-emerald-400"
                                      : "text-rose-400",
                                  )}
                                >
                                  {trade.totalPnLPercentage >= 0 ? "+" : ""}
                                  {trade.totalPnLPercentage?.toFixed(2)}%
                                </p>
                              </div>
                              <div className="p-4 rounded-2xl bg-white/[0.01] border border-white/5">
                                <p className="text-[9px] uppercase font-black text-gray-500 tracking-wider mb-1">
                                  Live Ratio
                                </p>
                                <p className="text-sm font-mono font-black text-blue-400">
                                  {trade.ratio !== undefined &&
                                  trade.ratio !== null
                                    ? Number(trade.ratio).toFixed(4)
                                    : "---"}
                                </p>
                              </div>
                            </div>

                            {/* Table */}
                            <div className="overflow-x-auto rounded-xl border border-white/5 bg-black/10">
                              <table className="w-full text-left border-collapse text-xs">
                                <thead>
                                  <tr className="border-b border-white/5 bg-white/[0.02] text-gray-400 font-bold uppercase tracking-wider text-[9px]">
                                    <th className="p-3">Option Component</th>
                                    <th className="p-3">Side</th>
                                    <th className="p-3">Expiry</th>
                                    <th className="p-3">Lots / Qty</th>
                                    <th className="p-3 text-right">
                                      Avg Entry
                                    </th>
                                    <th className="p-3 text-right">
                                      LTP / "BID & ASK"
                                    </th>
                                    <th className="p-3 text-right">
                                      Invested / Live
                                    </th>
                                    <th className="p-3 text-right">
                                      Value Ratio{" "}
                                      <span className="text-[8px] text-gray-500 font-normal lowercase block">
                                        inv / live
                                      </span>
                                    </th>
                                    <th className="p-3 text-right">Leg PnL</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-white/5 font-medium">
                                  {trade.legsData?.map(
                                    (leg: any, idx: number) => {
                                      const isLegCE = leg.optionType === "CE";
                                      const isLegBuy = leg.side === "BUY";
                                      return (
                                        <tr
                                          key={idx}
                                          className="hover:bg-white/[0.02] transition-colors"
                                        >
                                          <td className="p-3">
                                            <div className="flex items-center gap-2">
                                              <span
                                                className={cn(
                                                  "text-[9px] font-black px-1.5 py-0.5 rounded border leading-none",
                                                  isLegCE
                                                    ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                                                    : "bg-red-500/10 text-red-400 border-red-500/20",
                                                )}
                                              >
                                                {leg.optionType}
                                              </span>
                                              <span className="font-mono text-gray-200">
                                                {leg.tradingSymbol}
                                              </span>
                                            </div>
                                          </td>
                                          <td className="p-3">
                                            <span
                                              className={cn(
                                                "font-bold uppercase tracking-wider text-[10px]",
                                                isLegBuy
                                                  ? "text-emerald-400"
                                                  : "text-rose-400",
                                              )}
                                            >
                                              {leg.side}
                                            </span>
                                          </td>
                                          <td className="p-3 text-gray-400">
                                            {leg.expiry}
                                          </td>
                                          <td className="p-3 text-gray-300 font-mono">
                                            {leg.quantityLots} Lots{" "}
                                            <span className="text-gray-500">
                                              ({leg.openNetQty} Qty)
                                            </span>
                                          </td>
                                          <td className="p-3 text-right font-mono text-gray-300">
                                            ₹{leg.avgEntryPrice?.toFixed(2)}
                                          </td>
                                          {/* <td className="p-3 text-right font-mono text-gray-300">
                                            <span className="text-gray-400">
                                              ₹{leg.legLtp}
                                            </span>
                                            <span className="text-gray-500 mx-1">
                                              /
                                            </span>
                                            <span className="text-blue-400">
                                              ₹{leg.livePrice}
                                            </span>
                                          </td> */}
                                          <td className="p-3 text-right font-mono text-gray-300">
                                            <span className="text-gray-400">
                                              ₹
                                              {getLivePrice(
                                                leg.tokenNumber,
                                                leg.legLtp,
                                              )?.toFixed(2) ?? leg.legLtp}
                                            </span>
                                            <span className="text-gray-500 mx-1">
                                              /
                                            </span>
                                            <span className="text-blue-400">
                                              ₹{leg.livePrice}
                                            </span>
                                          </td>
                                          <td className="p-3 text-right font-mono text-gray-300">
                                            <span className="text-gray-400">
                                              ₹{leg.investedValue?.toFixed(2)}
                                            </span>
                                            <span className="text-gray-500 mx-1">
                                              /
                                            </span>
                                            <span className="text-gray-200 ">
                                              ₹{leg.liveValue?.toFixed(2)}
                                            </span>
                                          </td>
                                          <td className="p-3 text-right font-mono text-gray-300">
                                            <span className="text-gray-400">
                                              {leg.valueRatioInvested !==
                                                undefined &&
                                              leg.valueRatioInvested !== null
                                                ? Number(
                                                    leg.valueRatioInvested,
                                                  ).toFixed(4)
                                                : "---"}
                                            </span>
                                            <span className="text-gray-500 mx-1">
                                              /
                                            </span>
                                            <span className="text-gray-200  text-lg">
                                              {leg.valueRatio !== undefined &&
                                              leg.valueRatio !== null
                                                ? Number(
                                                    leg.valueRatio,
                                                  ).toFixed(4)
                                                : "---"}
                                            </span>
                                            {(() => {
                                              const trig =
                                                leg.optionType === "CE"
                                                  ? (strategy.neutralizeTriggerRatioCe ??
                                                    strategy.neutralizeTriggerRatio)
                                                  : (strategy.neutralizeTriggerRatioPe ??
                                                    strategy.neutralizeTriggerRatio);
                                              if (
                                                !strategy.neutralizeDeltaEnabled ||
                                                trig == null
                                              )
                                                return null;
                                              return (
                                                <span className="text-[8px] text-gray-500 block">
                                                  ND{" "}
                                                  {
                                                    strategy.neutralizeTriggerDirection
                                                  }{" "}
                                                  {trig}
                                                </span>
                                              );
                                            })()}
                                            {/* exit ration block  */}
                                            <span className="text-gray-200  text-lg">
                                              {leg.valueRatio !== undefined &&
                                              leg.valueRatio !== null
                                                ? Number(
                                                    leg.valueRatio,
                                                  ).toFixed(4)
                                                : "---"}
                                            </span>
                                            {(() => {
                                              const trig =
                                                leg.optionType === "CE"
                                                  ? (strategy.neutralizeTriggerRatioCe ??
                                                    strategy.neutralizeTriggerRatio)
                                                  : (strategy.neutralizeTriggerRatioPe ??
                                                    strategy.neutralizeTriggerRatio);
                                              if (
                                                !strategy.neutralizeDeltaEnabled ||
                                                trig == null
                                              )
                                                return null;
                                              return (
                                                <span className="text-[8px] text-gray-500 block">
                                                  ND{" "}
                                                  {
                                                    strategy.neutralizeTriggerDirection
                                                  }{" "}
                                                  {trig}
                                                </span>
                                              );
                                            })()}

                                            {/* ⬇⬇⬇ ADD THE NEW BLOCK HERE ⬇⬇⬇ */}
                                          </td>
                                          <td
                                            className={cn(
                                              "p-3 text-right font-mono font-bold",
                                              leg.livePnL >= 0
                                                ? "text-emerald-400"
                                                : "text-rose-400",
                                            )}
                                          >
                                            {leg.livePnL >= 0 ? "+" : ""}₹
                                            {leg.livePnL?.toFixed(2)}
                                          </td>
                                        </tr>
                                      );
                                    },
                                  )}
                                </tbody>
                                <tfoot className="border-t border-white/10 bg-white/[0.02] font-semibold text-gray-300">
                                  <tr className="hover:bg-white/[0.02] transition-colors">
                                    <td className="p-3 font-bold" colSpan={4}>
                                      TOTALS
                                    </td>
                                    <td className="p-3 text-right font-mono">
                                      ₹{totalAvgEntry.toFixed(2)}
                                    </td>
                                    <td className="p-3 text-right font-mono">
                                      <span className="text-gray-400">
                                        ₹{totalLtp.toFixed(2)}
                                      </span>
                                      <span className="text-gray-500 mx-1">
                                        /
                                      </span>
                                      <span className="text-blue-400">
                                        ₹{totalLivePrice.toFixed(2)}
                                      </span>
                                    </td>
                                    <td className="p-3 text-right font-mono text-xs">
                                      <span className="text-gray-400">
                                        ₹
                                        {trade.legsData
                                          ?.reduce(
                                            (sum: number, l: any) =>
                                              sum +
                                              (Number(l.investedValue) || 0),
                                            0,
                                          )
                                          .toFixed(2)}
                                      </span>
                                      <span className="text-gray-500 mx-1">
                                        /
                                      </span>
                                      <span className="text-gray-200">
                                        ₹
                                        {trade.legsData
                                          ?.reduce(
                                            (sum: number, l: any) =>
                                              sum + (Number(l.liveValue) || 0),
                                            0,
                                          )
                                          .toFixed(2)}
                                      </span>
                                    </td>
                                    {/* <td className="p-3 text-right font-mono">
                                      ---
                                    </td> */}
                                    {/* <td className="p-3 text-right font-mono">
                                      <span className="text-gray-500 text-[9px] block">
                                        CE / PE LTP
                                      </span>
                                      <span className="text-blue-400 font-bold text-base">
                                        {ltpRatio !== null
                                          ? ltpRatio.toFixed(4)
                                          : "---"}
                                      </span>
                                    </td> */}
                                    <td className="p-3 text-right font-mono">
                                      <span className="text-gray-500 text-[9px] block">
                                        CE / PE LTP | EXIT PX
                                      </span>
                                      <span className="text-gray-300 text-sm">
                                        {ltpRatio !== null
                                          ? ltpRatio.toFixed(4)
                                          : "---"}
                                      </span>
                                      <span className="text-gray-500 mx-1">
                                        /
                                      </span>
                                      <span
                                        className={cn(
                                          "font-bold text-base transition-all duration-300",
                                          ratioBreached
                                            ? "text-red-500 animate-pulse"
                                            : "text-blue-400",
                                        )}
                                      >
                                        {exitSideRatio !== null
                                          ? exitSideRatio.toFixed(4)
                                          : "---"}
                                      </span>
                                      <span className="text-[8px] text-gray-500 block">
                                        band {ratioLower} – {ratioUpper}
                                        {ratioExitOn
                                          ? " (exit ON)"
                                          : " (exit OFF)"}
                                      </span>
                                    </td>
                                    <td
                                      className={cn(
                                        "p-3 text-right font-mono font-bold",
                                        trade.legsData?.reduce(
                                          (sum: number, l: any) =>
                                            sum + (Number(l.livePnL) || 0),
                                          0,
                                        ) >= 0
                                          ? "text-emerald-400"
                                          : "text-rose-400",
                                      )}
                                    >
                                      {trade.legsData?.reduce(
                                        (sum: number, l: any) =>
                                          sum + (Number(l.livePnL) || 0),
                                        0,
                                      ) >= 0
                                        ? "+"
                                        : ""}
                                      ₹
                                      {trade.legsData
                                        ?.reduce(
                                          (sum: number, l: any) =>
                                            sum + (Number(l.livePnL) || 0),
                                          0,
                                        )
                                        .toFixed(2)}
                                    </td>
                                  </tr>
                                </tfoot>
                              </table>
                            </div>

                            {/* Net Straddle Summary */}
                            <div className="p-4 rounded-xl border border-white/5 bg-white/[0.01] grid grid-cols-1 sm:grid-cols-3 gap-4">
                              <div className="p-3 rounded-xl bg-white/[0.01] border border-white/5">
                                <p className="text-[9px] uppercase font-black text-gray-500 tracking-wider mb-1">
                                  Total Avg Entry
                                </p>
                                <p className="text-sm font-mono font-black text-gray-200">
                                  ₹{totalAvgEntry.toFixed(2)}
                                </p>
                              </div>
                              <div className="p-3 rounded-xl bg-white/[0.01] border border-white/5">
                                <p className="text-[9px] uppercase font-black text-gray-500 tracking-wider mb-1">
                                  Total LTP / "BID & ASK"
                                </p>
                                <p className="text-sm font-mono font-black text-gray-200">
                                  <span className="text-gray-400">
                                    ₹{totalLtp.toFixed(2)}
                                  </span>
                                  <span className="text-gray-500 mx-1">/</span>
                                  <span className="text-blue-400">
                                    ₹{totalLivePrice.toFixed(2)}
                                  </span>
                                </p>
                              </div>
                              <div className="p-3 rounded-xl bg-white/[0.01] border border-white/5">
                                <p className="text-[9px] uppercase font-black text-gray-500 tracking-wider mb-1">
                                  Net Straddle Diff (Entry - LTP)
                                </p>
                                <p
                                  className={cn(
                                    "text-sm font-mono font-black",
                                    netStraddleDiff >= 0
                                      ? "text-emerald-400"
                                      : "text-rose-400",
                                  )}
                                >
                                  {netStraddleDiff >= 0 ? "+" : ""}₹
                                  {netStraddleDiff.toFixed(2)}
                                  <span className="text-[9px] text-gray-500 font-normal ml-2 lowercase block sm:inline">
                                    (vs live:{" "}
                                    <span
                                      className={cn(
                                        netStraddleDiffLive >= 0
                                          ? "text-emerald-400"
                                          : "text-rose-400",
                                      )}
                                    >
                                      {netStraddleDiffLive >= 0 ? "+" : ""}₹
                                      {netStraddleDiffLive.toFixed(2)}
                                    </span>
                                    )
                                  </span>
                                </p>
                              </div>
                            </div>

                            {/* Underlying Day High / Low Exit Details */}
                            {trade.underlyingDayRange &&
                              (() => {
                                const dayRange = trade.underlyingDayRange;

                                return (
                                  <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-5">
                                    <div className="flex items-center justify-between mb-5">
                                      <div>
                                        <h4 className="text-xs font-black uppercase tracking-widest text-blue-400">
                                          Underlying Day Range
                                        </h4>

                                        <p className="text-[10px] text-gray-500 mt-1">
                                          Day High / Low Exit Monitoring
                                        </p>
                                      </div>

                                      <span
                                        className={cn(
                                          "text-[10px] px-3 py-1 rounded-full font-bold border",
                                          dayRange.exitEnabled
                                            ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                                            : "bg-gray-500/10 text-gray-400 border-gray-500/20",
                                        )}
                                      >
                                        {dayRange.exitEnabled
                                          ? "EXIT ENABLED"
                                          : "EXIT DISABLED"}
                                      </span>
                                    </div>

                                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                      {/* Day High */}
                                      <div className="p-3 rounded-xl bg-white/[0.02] border border-white/5">
                                        <p className="text-[9px] uppercase font-bold text-gray-500 mb-2">
                                          Day High
                                        </p>

                                        <p className="text-lg font-mono font-black text-emerald-400">
                                          ₹{formatPrice(dayRange.dayHigh)}
                                        </p>
                                      </div>

                                      {/* Day Low */}
                                      <div className="p-3 rounded-xl bg-white/[0.02] border border-white/5">
                                        <p className="text-[9px] uppercase font-bold text-gray-500 mb-2">
                                          Day Low
                                        </p>

                                        <p className="text-lg font-mono font-black text-rose-400">
                                          ₹{formatPrice(dayRange.dayLow)}
                                        </p>
                                      </div>

                                      {/* High Trigger */}
                                      <div className="p-3 rounded-xl bg-white/[0.02] border border-white/5">
                                        <p className="text-[9px] uppercase font-bold text-gray-500 mb-2">
                                          High Trigger Level
                                        </p>

                                        <p className="text-lg font-mono font-black text-emerald-300">
                                          {dayRange.highTriggerLevel !== null &&
                                          dayRange.highTriggerLevel !==
                                            undefined
                                            ? `₹${formatPrice(dayRange.highTriggerLevel)}`
                                            : "---"}
                                        </p>
                                      </div>

                                      {/* Low Trigger */}
                                      <div className="p-3 rounded-xl bg-white/[0.02] border border-white/5">
                                        <p className="text-[9px] uppercase font-bold text-gray-500 mb-2">
                                          Low Trigger Level
                                        </p>

                                        <p className="text-lg font-mono font-black text-rose-300">
                                          {dayRange.lowTriggerLevel !== null &&
                                          dayRange.lowTriggerLevel !== undefined
                                            ? `₹${formatPrice(dayRange.lowTriggerLevel)}`
                                            : "---"}
                                        </p>
                                      </div>
                                    </div>

                                    <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mt-5 pt-4 border-t border-white/5">
                                      <div>
                                        <p className="text-[9px] uppercase font-bold text-gray-500">
                                          Threshold
                                        </p>

                                        <p className="text-sm font-mono font-bold text-white mt-1">
                                          {dayRange.thresholdPercent !== null &&
                                          dayRange.thresholdPercent !==
                                            undefined
                                            ? `${Number(dayRange.thresholdPercent)}%`
                                            : "---"}
                                        </p>
                                      </div>

                                      <div>
                                        <p className="text-[9px] uppercase font-bold text-gray-500">
                                          Captured At
                                        </p>

                                        <p className="text-xs font-mono text-gray-300 mt-1">
                                          {dayRange.capturedAtIST || "---"}
                                        </p>
                                      </div>

                                      <div>
                                        <p className="text-[9px] uppercase font-bold text-gray-500">
                                          Last Updated
                                        </p>

                                        <p className="text-xs font-mono text-blue-400 mt-1">
                                          {dayRange.lastUpdatedIST || "---"}
                                        </p>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })()}
                          </div>
                        );
                      }

                      const message = trade?.message || "No trade running";
                      return (
                        <div className="flex items-center justify-between text-xs text-gray-500 font-semibold uppercase tracking-wider">
                          <div className="flex items-center gap-2">
                            <AlertCircle className="h-3.5 w-3.5 text-gray-600" />
                            <span>
                              Active Trade Status:{" "}
                              <span className="text-gray-400">{message}</span>
                            </span>
                          </div>
                          <button
                            onClick={() => fetchActiveTrade(strategy)}
                            className="p-1 rounded bg-white/5 hover:bg-white/10 text-gray-400 transition-all flex items-center gap-1"
                            title="Refresh Trade Status"
                          >
                            <RefreshCcw
                              className={cn(
                                "h-3 w-3",
                                activeTradesLoading[strategy._id] &&
                                  "animate-spin",
                              )}
                            />
                          </button>
                        </div>
                      );
                    })()
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <AutoStradleFormModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSubmit={handleSubmit}
        initialData={selectedStrategy}
      />
    </div>
  );
}
