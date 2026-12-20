import { formatTime12h } from "../utils/formatters";

const SUGGESTED_QUESTIONS = {
  en: [
    "Can I run my geyser right now?",
    "Explain today's morning plan",
    "Why does my MCB trip?",
    "How do I save electricity bill?",
  ],
  hi: [
    "क्या मैं अभी गीज़र चला सकता हूँ?",
    "आज की सुबह की योजना समझाएं",
    "मेरा MCB बार-बार क्यों ट्रिप होता है?",
    "बिजली का बिल कैसे बचाएं?",
  ],
  mr: [
    "मी आत्ता गीझर चालू करू शकतो का?",
    "आजचे सकाळचे वेळापत्रक समजावून सांगा",
    "माझा MCB का ट्रिप होतो?",
    "वीज बिल कसे वाचवायचे?",
  ],
};

export function generateAssistantReply(question, { advisor, optimizeResult, breakerLimitWatts, lang = "en" }) {
  const q = (question || "").toLowerCase();
  const city = advisor?.city_name || "your city";
  const rate = advisor?.current_rate_inr_per_kwh != null ? `₹${Number(advisor.current_rate_inr_per_kwh).toFixed(2)}` : "₹7.00";
  const tier = advisor?.current_tier || "normal";
  const nextCheap = advisor?.next_off_peak_at ? formatTime12h(advisor.next_off_peak_at) : null;

  const isRightNowQuery =
    q.includes("now") || q.includes("geyser") || q.includes("run") || q.includes("अभी") || q.includes("गीज़र") || q.includes("आत्ता") || q.includes("गीझर");
  const isPlanQuery =
    q.includes("plan") || q.includes("schedule") || q.includes("explain") || q.includes("योजना") || q.includes("समजा") || q.includes("वेळापत्रक");
  const isMcbQuery =
    q.includes("mcb") || q.includes("trip") || q.includes("breaker") || q.includes("ट्रिप");

  if (lang === "hi") {
    if (isPlanQuery && optimizeResult?.status === "ok") {
      const steps = (optimizeResult.schedule || [])
        .map((s, idx) => `${idx + 1}. ${formatTime12h(s.start_time)} पर ${s.name} (${s.duration_mins} मिनट)`)
        .join("\n");
      return `आज का आपका ${Math.round(breakerLimitWatts / 1000)} kW सुरक्षित प्लान:\n${steps}\nअधिकतम लोड ${optimizeResult.summary?.peak_scheduled_watts} W रहेगा—MCB बिल्कुल ट्रिप नहीं होगा और ₹${Number(optimizeResult.summary?.tariff_savings_inr || 0).toFixed(2)} की बचत होगी!`;
    }
    if (isRightNowQuery) {
      if (tier === "off_peak") {
        return `हाँ! ${city} में अभी सबसे सस्ता समय है (${rate}/यूनिट)। आप बिना चिंता गीज़र चला सकते हैं।`;
      }
      return `${city} में अभी बिजली दर ${rate}/यूनिट है${nextCheap ? ` और सस्ता समय ${nextCheap} से शुरू होगा` : ""}। एक बार में केवल एक भारी उपकरण चलाएं।`;
    }
    if (isMcbQuery) {
      return `जब गीज़र (2000 W), केतली (1500 W) और हीटर (1200 W) एक साथ चलते हैं, तो लोड ${breakerLimitWatts} W की सीमा पार कर जाता है और MCB ट्रिप हो जाता है। LoadLens इन्हें बारी-बारी से चलाता है।`;
    }
    return `LoadLens आपके शहर (${city}) के सस्ते घंटों में उपकरणों को शेड्यूल करता है ताकि MCB सुरक्षित रहे और बिजली बिल भी कम आए।`;
  }

  if (lang === "mr") {
    if (isPlanQuery && optimizeResult?.status === "ok") {
      const steps = (optimizeResult.schedule || [])
        .map((s, idx) => `${idx + 1}. ${formatTime12h(s.start_time)} ला ${s.name} (${s.duration_mins} मिनिटे)`)
        .join("\n");
      return `आजचे तुमचे ${Math.round(breakerLimitWatts / 1000)} kW सुरक्षित वेळापत्रक:\n${steps}\nकमाल लोड ${optimizeResult.summary?.peak_scheduled_watts} W राहील—MCB अजिबात ट्रिप होणार नाही आणि ₹${Number(optimizeResult.summary?.tariff_savings_inr || 0).toFixed(2)} वाचतील!`;
    }
    if (isRightNowQuery) {
      if (tier === "off_peak") {
        return `हो! ${city} मध्ये आत्ता सर्वात स्वस्त वेळ आहे (${rate}/युनिट). तुम्ही निश्चिंतपणे गीझर चालू करू शकता.`;
      }
      return `${city} मध्ये सध्या दर ${rate}/युनिट आहे${nextCheap ? ` आणि स्वस्त वेळ ${nextCheap} ला सुरू होईल` : ""}. एका वेळी एकच जड उपकरण वापरा.`;
    }
    if (isMcbQuery) {
      return `गीझर (2000 W), केटल (1500 W) आणि हीटर एकाच वेळी लावल्यास लोड ${breakerLimitWatts} W मर्यादेपेक्षा जास्त होतो आणि MCB ट्रिप होतो. LoadLens हे आळीपाळीने चालवतो.`;
    }
    return `LoadLens तुमच्या शहराच्या (${city}) स्वस्त वेळेत उपकरणे सेट करतो जेणेकरून MCB सुरक्षित राहील आणि वीज बिल कमी येईल.`;
  }

  // English default
  if (isPlanQuery) {
    if (optimizeResult?.status === "ok") {
      const steps = (optimizeResult.schedule || [])
        .map((s, idx) => `${idx + 1}. ${formatTime12h(s.start_time)} → ${s.name} (${s.duration_mins} mins)`)
        .join("\n");
      return `Here is your safe ${breakerLimitWatts.toLocaleString()} W plan:\n${steps}\nPeak load stays at ${optimizeResult.summary?.peak_scheduled_watts?.toLocaleString()} W (MCB safe!) and saves ₹${Number(optimizeResult.summary?.tariff_savings_inr || 0).toFixed(2)} vs. busy hours.`;
    }
    if (optimizeResult?.status === "conflict") {
      return `Your current appliances overlap too tightly before their deadlines under ${breakerLimitWatts.toLocaleString()} W. Tap one of the yellow "Tap to Fix" buttons on the Plan tab and I will re-solve it instantly!`;
    }
  }

  if (isRightNowQuery) {
    if (tier === "off_peak") {
      return `Yes! ${city} is in cheap off-peak hours right now (${rate}/unit). It's the best time to run your geyser.`;
    }
    if (tier === "peak") {
      return `${city} is in busy peak hours right now (${rate}/unit). Run only one heavy appliance at a time—or wait until ${nextCheap || "off-peak hours"} for the cheapest rate.`;
    }
    return `${city} is at normal daytime tariff (${rate}/unit). Avoid running geyser + heater together; cheapest hours start at ${nextCheap || "night"}.`;
  }

  if (isMcbQuery) {
    return `Running a geyser (2,000 W), kettle (1,500 W), and heater (1,200 W) at the same time pulls 4,700 W—which trips a ${breakerLimitWatts.toLocaleString()} W MCB! LoadLens staggers them one by one so you never cross your limit.`;
  }

  return `LoadLens checks ${city}'s cheap vs. busy electricity hours and gives your family simple 12-hour ON/OFF steps so your ${breakerLimitWatts.toLocaleString()} W MCB never trips and your bills stay low.`;
}

export default function AssistantDrawer({
  open,
  onClose,
  messages = [],
  inputText,
  onChangeInput,
  onSendMessage,
  typing,
  lang = "en",
  t,
}) {
  if (!open) return null;

  const chips = SUGGESTED_QUESTIONS[lang] || SUGGESTED_QUESTIONS.en;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!inputText.trim() || typing) return;
    onSendMessage(inputText.trim());
  };

  return (
    <div className="fixed sm:absolute inset-0 z-40 flex flex-col justify-end bg-black/35 backdrop-blur-[2px] animate-enter">
      {/* Tap top area to close */}
      <div className="flex-1" onClick={onClose} aria-hidden="true" />

      <div className="mx-2 mb-2 sm:mx-2.5 sm:mb-2.5 flex max-h-[82%] flex-col overflow-hidden rounded-3xl border border-[#E6DDD0] bg-[#FAF6F0] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-[#E8DFD1] bg-white px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#EA580C] to-[#F59E0B] text-base text-white shadow-2xs">
              🤖
            </div>
            <div>
              <h2 className="text-sm font-black text-[#231F1B] leading-none">{t.aiTitle}</h2>
              <p className="mt-0.5 text-[10px] font-semibold text-[#6E6459]">{t.aiSub}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[#DDD2C2] bg-[#FAF6F0] px-2.5 py-1 text-xs font-extrabold text-[#231F1B] hover:bg-[#EFE7DA] cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Messages Feed */}
        <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-line ${
                  msg.role === "user"
                    ? "bg-[#231F1B] text-white font-semibold rounded-br-sm"
                    : "bg-white border border-[#E6DDD0] text-[#231F1B] shadow-2xs rounded-bl-sm"
                }`}
              >
                {msg.text}
              </div>
            </div>
          ))}

          {typing && (
            <div className="flex justify-start">
              <div className="rounded-2xl rounded-bl-sm border border-[#E6DDD0] bg-white px-3.5 py-2 text-xs font-bold text-[#6E6459] animate-pulse">
                •••
              </div>
            </div>
          )}
        </div>

        {/* Quick Question Chips */}
        <div className="flex gap-1.5 overflow-x-auto px-3.5 pb-2">
          {chips.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => onSendMessage(q)}
              className="shrink-0 rounded-full border border-orange-200 bg-orange-50 px-3 py-1 text-[11px] font-bold text-orange-800 hover:bg-orange-100 transition cursor-pointer"
            >
              {q}
            </button>
          ))}
        </div>

        {/* Chat Input */}
        <form onSubmit={handleSubmit} className="flex items-center gap-2 border-t border-[#E8DFD1] bg-white p-2.5">
          <input
            type="text"
            value={inputText}
            onChange={(e) => onChangeInput(e.target.value)}
            placeholder={t.aiPlaceholder}
            className="flex-1 rounded-xl border border-[#DDD2C2] bg-[#FAF6F0]/70 px-3 py-2 text-xs font-medium text-[#231F1B] placeholder:text-[#8B7F72] focus:border-[#EA580C] focus:bg-white focus:outline-none"
          />
          <button
            type="submit"
            disabled={!inputText.trim() || typing}
            className="rounded-xl bg-[#EA580C] px-3.5 py-2 text-xs font-extrabold text-white hover:bg-[#DC4E06] disabled:opacity-45 transition cursor-pointer"
          >
            ➤
          </button>
        </form>
      </div>
    </div>
  );
}
