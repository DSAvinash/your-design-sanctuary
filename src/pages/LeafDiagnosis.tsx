import { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ImagePlus, Leaf, MessageCircle, Upload } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import {
  DiagnosisResult,
  ScanRecord,
  diagnoseLeaf,
  fileToDataUrl,
  loadScans,
  normalizeConfidence,
  saveScan,
} from "@/lib/diagnosis";

export default function LeafDiagnosis() {
  const { t } = useTranslation();
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [result, setResult] = useState<DiagnosisResult | null>(null);
  const [scans, setScans] = useState<ScanRecord[]>(() => loadScans());
  const [isDragging, setIsDragging] = useState(false);

  const handleFile = async (file: File) => {
    try {
      const dataUrl = await fileToDataUrl(file);
      setImageDataUrl(dataUrl);
      setResult(null);
    } catch (err) {
      toast({
        title: "Invalid Image",
        description: err instanceof Error ? err.message : "Please upload a clear leaf image in JPEG, PNG, or WebP format.",
        variant: "destructive",
      });
    }
  };

  const handleDiagnose = async () => {
    if (!imageDataUrl || isAnalyzing) return;
    setIsAnalyzing(true);
    try {
      const res = await diagnoseLeaf(imageDataUrl);
      setResult(res);
      const record: ScanRecord = {
        id: crypto.randomUUID(),
        timestamp: Date.now(),
        imageDataUrl,
        result: res,
      };
      saveScan(record);
      setScans(loadScans());
    } catch (err) {
      const message = err instanceof Error ? err.message : "";
      let desc = t("diagnosis.errorNetwork");
      if (message === "CONFIG_MISSING") {
        desc = t("diagnosis.errorConfig");
      } else if (message.includes("quota") || message.includes("429")) {
        desc = "Gemini API rate limit or quota exceeded. Please wait a moment and retry.";
      } else if (message.includes("timeout") || message.includes("timed out")) {
        desc = "Disease detection request timed out. Please retry.";
      } else if (message) {
        desc = message;
      }
      toast({
        title: t("diagnosis.errorTitle"),
        description: desc,
        variant: "destructive",
      });
    } finally {
      setIsAnalyzing(false);
    }
  };

  const reset = () => {
    setImageDataUrl(null);
    setResult(null);
  };

  const confidencePct = result ? normalizeConfidence(result.confidence) : null;
  const isHealthy = result?.severity?.toLowerCase() === "healthy";

  return (
    <div className="bg-surface font-body text-on-surface min-h-screen">
      <header className="sticky top-0 z-30 border-b border-outline-variant/30 bg-surface/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <Link to="/" className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-on-primary">
              <span className="font-headline font-bold text-sm">AV</span>
            </div>
            <div>
              <span className="font-headline font-semibold tracking-tight">AgroVision</span>
              <span className="ml-2 rounded-md bg-secondary/15 px-2 py-0.5 text-[10px] font-semibold text-secondary uppercase tracking-widest">
                Leaf Diagnosis
              </span>
            </div>
          </Link>
          <div className="flex items-center gap-3">
            <LanguageSwitcher />
            <Link
              to="/agro-assist"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/5 px-3 py-1 text-xs font-semibold text-primary transition hover:bg-primary/10"
            >
              Ask AI Agronomist →
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-8">
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-6">
            <div className="rounded-3xl border border-outline-variant/40 bg-surface-container-lowest p-6 shadow-sm">
              <h1 className="font-headline text-2xl font-bold tracking-tight">
                {t("diagnosis.title", "Instant Leaf Disease Detection")}
              </h1>
              <p className="mt-1 text-sm text-on-surface-variant">
                {t("diagnosis.subtitle", "Upload or capture a clear photo of any affected plant leaf for automated pathology and treatment options.")}
              </p>

              <div className="mt-6">
                {!imageDataUrl ? (
                  <label
                    onDragOver={(event) => {
                      event.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={(event) => {
                      event.preventDefault();
                      setIsDragging(false);
                      const file = event.dataTransfer.files[0];
                      if (file) void handleFile(file);
                    }}
                    className={`group grid cursor-pointer overflow-hidden rounded-3xl border transition-all duration-300 focus-within:ring-4 focus-within:ring-secondary/15 md:grid-cols-[0.9fr_1.1fr] ${
                      isDragging
                        ? "border-secondary bg-secondary/10 ring-4 ring-secondary/10"
                        : "border-outline-variant/50 bg-surface-container-low/50 hover:border-primary/40 hover:shadow-lg"
                    }`}
                  >
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void handleFile(file);
                        e.currentTarget.value = "";
                      }}
                    />
                    <div className="relative min-h-48 overflow-hidden bg-primary md:min-h-[320px]">
                      <img
                        src="https://lh3.googleusercontent.com/aida-public/AB6AXuBeAkre_euHwX7TzsCNf-eqR0NrHSwtAOeTZxo69vRh8dtfAp7rCDrvCJVKApj3oEhU_LuvUHAkgWkQSzfFfh_EMu9B9Kampm5dkjxWAMYu68EvMQxODAbQpDxyNfqkvHfqXuyb98VNNrpigX2sxANgeGaw1MDrYey6YfEoEF6023gAOp8_xTObzjrMQUhk-rWdwVrXYqb_7rjM19emD-ixZvVtp81CAw2zAhsN2yzx7WruRRoevkWSv3XA43XefWfgGA3MhmaHi0Y0"
                        alt="Close-up of a leaf ready for crop health analysis"
                        className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-primary/90 via-primary/15 to-primary/10" />
                      <div className="absolute left-5 top-5 inline-flex items-center gap-2 rounded-full border border-white/25 bg-black/20 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-white backdrop-blur-md">
                        <Leaf className="h-3.5 w-3.5" />
                        Crop health scan
                      </div>
                      <div className="absolute bottom-5 left-5 right-5 text-left text-white">
                        <p className="font-headline text-xl font-semibold tracking-tight">A closer look starts here.</p>
                        <p className="mt-1 text-xs text-white/75">Clear, well-lit leaf photos give the best results.</p>
                      </div>
                    </div>
                    <div className="flex min-h-64 flex-col items-center justify-center px-6 py-9 text-center md:min-h-[320px] md:px-8">
                      <div className={`flex h-14 w-14 items-center justify-center rounded-2xl transition-colors ${
                        isDragging ? "bg-secondary text-on-secondary" : "bg-primary/8 text-primary group-hover:bg-primary/12"
                      }`}>
                        <ImagePlus className="h-6 w-6" />
                      </div>
                      <h2 className="mt-5 font-headline text-lg font-semibold tracking-tight text-on-surface">
                        {isDragging ? "Drop your photo to begin" : "Add a leaf photo"}
                      </h2>
                      <p className="mt-2 max-w-xs text-sm leading-relaxed text-on-surface-variant">
                        Drag and drop an image here, or browse your device.
                      </p>
                      <span className="mt-5 inline-flex items-center gap-2 rounded-full bg-primary px-5 py-3 text-xs font-semibold tracking-wide text-on-primary shadow-sm transition group-hover:-translate-y-0.5 group-hover:shadow-md">
                        <Upload className="h-4 w-4" />
                        Choose a photo
                      </span>
                      <p className="mt-4 text-[11px] font-medium tracking-wide text-on-surface-variant/80">
                        JPG, PNG or WebP <span className="mx-1.5">·</span> Up to 15 MB
                      </p>
                    </div>
                  </label>
                ) : (
                  <div className="space-y-4">
                    <div className="relative overflow-hidden rounded-2xl border border-outline-variant/40 bg-black">
                      <img
                        src={imageDataUrl}
                        alt="Leaf preview"
                        className="max-h-96 w-full object-contain mx-auto"
                      />
                    </div>
                    <div className="flex gap-3">
                      <button
                        onClick={handleDiagnose}
                        disabled={isAnalyzing}
                        className="flex-1 rounded-full bg-primary py-3 font-headline text-xs font-bold uppercase tracking-widest text-on-primary shadow-sm hover:opacity-90 disabled:opacity-50"
                      >
                        {isAnalyzing ? "Analyzing leaf with AI..." : "Detect Disease"}
                      </button>
                      <button
                        onClick={reset}
                        className="rounded-full border border-outline-variant px-5 py-3 text-xs font-semibold hover:bg-surface-container"
                      >
                        Change Photo
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Results display */}
            {result && (
              <div className="rounded-3xl border border-outline-variant/40 bg-surface-container-lowest p-6 shadow-sm space-y-4">
                <div className="flex items-center justify-between gap-4 border-b border-outline-variant/20 pb-4">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-widest text-primary">Diagnosis Report</span>
                    <h2 className="font-headline text-xl font-bold">{result.disease}</h2>
                  </div>
                  <div className="text-right">
                    <span className="text-2xl font-bold font-headline text-primary">{confidencePct}%</span>
                    <p className="text-[11px] text-on-surface-variant uppercase tracking-wider">Confidence</p>
                  </div>
                </div>

                {result.description && (
                  <p className="text-sm leading-relaxed text-on-surface-variant">{result.description}</p>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-2xl border border-outline-variant/30 bg-surface-container-low/50 p-4">
                    <span className="font-bold text-xs text-primary uppercase tracking-wider">Organic Care</span>
                    <ul className="mt-2 space-y-1 text-xs text-on-surface-variant list-disc pl-4">
                      {result.treatment.organic.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="rounded-2xl border border-outline-variant/30 bg-surface-container-low/50 p-4">
                    <span className="font-bold text-xs text-primary uppercase tracking-wider">Chemical Guidance</span>
                    <ul className="mt-2 space-y-1 text-xs text-on-surface-variant list-disc pl-4">
                      {result.treatment.chemical.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* History sidebar */}
          <div className="lg:col-span-5 space-y-6">
            <div className="rounded-3xl border border-outline-variant/40 bg-surface-container-lowest p-6 shadow-sm">
              <h3 className="font-headline text-sm font-bold uppercase tracking-wider text-on-surface">Recent Scans</h3>
              {scans.length === 0 ? (
                <p className="mt-4 text-xs text-on-surface-variant">No previous scans found on this device.</p>
              ) : (
                <div className="mt-4 space-y-3 max-h-[500px] overflow-y-auto pr-1">
                  {scans.map((s) => (
                    <Link
                      key={s.id}
                      to={`/agro-assist?scan=${encodeURIComponent(s.id)}`}
                      aria-label={`Ask AgroAssist about ${s.result.disease}`}
                      className="flex items-center gap-3 rounded-2xl border border-outline-variant/30 p-3 transition hover:bg-surface-container"
                    >
                      <img src={s.imageDataUrl} alt="" className="h-12 w-12 rounded-xl object-cover" />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold truncate">{s.result.disease}</p>
                        <p className="text-[10px] text-on-surface-variant">
                          {new Date(s.timestamp).toLocaleDateString()} · {normalizeConfidence(s.result.confidence)}%
                        </p>
                      </div>
                      <MessageCircle className="h-4 w-4 shrink-0 text-primary/70" aria-hidden="true" />
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
