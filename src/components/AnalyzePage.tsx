import { useRef, useState, type DragEvent, type ChangeEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FileText,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { EASE_OUT_EXPO, RevealOnScroll } from './MotionPrimitives';
import type {
  ApiErrorResponse,
  ApiSuccessResponse,
  CareerAnalysisReport,
  ExtractResumeResponse,
} from '../types/analysis';

interface AnalyzePageProps {
  onAnalysisComplete: (report: CareerAnalysisReport) => void;
  onAuthExpired?: () => void;
}

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
const UPLOAD_TIMEOUT_MS = 35_000;
const HEALTH_CHECK_TIMEOUT_MS = 5_000;

function resolveApiUrl(endpoint: string): string {
  const configuredBase = import.meta.env.VITE_API_BASE_URL?.trim();
  if (configuredBase) {
    return `${configuredBase.replace(/\/+$/, '')}${endpoint}`;
  }
  return endpoint;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 8192;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    let chunkStr = '';
    for (let j = 0; j < slice.length; j += 1) {
      chunkStr += String.fromCharCode(slice[j]);
    }
    parts.push(chunkStr);
  }
  return btoa(parts.join(''));
}

async function parseJsonResponseSafely<T>(
  response: Response
): Promise<{ data: T | null; isJson: boolean }> {
  const raw = await response.text();
  if (!raw) {
    return { data: null, isJson: false };
  }
  try {
    return { data: JSON.parse(raw) as T, isJson: true };
  } catch {
    return { data: null, isJson: false };
  }
}

function parseJsonStringSafely<T>(raw: string): { data: T | null; isJson: boolean } {
  if (!raw) {
    return { data: null, isJson: false };
  }
  try {
    return { data: JSON.parse(raw) as T, isJson: true };
  } catch {
    return { data: null, isJson: false };
  }
}

type ServerHealthState = 'healthy' | 'redirected' | 'unreachable' | 'unhealthy';

async function checkUploadServerHealth(): Promise<ServerHealthState> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), HEALTH_CHECK_TIMEOUT_MS);
  try {
    const res = await fetch(resolveApiUrl('/api/health'), {
      method: 'GET',
      credentials: 'same-origin',
      redirect: 'manual',
      cache: 'no-store',
      signal: controller.signal,
    });
    if (res.type === 'opaqueredirect' || res.status === 0) {
      return 'redirected';
    }
    return res.ok ? 'healthy' : 'unhealthy';
  } catch {
    return 'unreachable';
  } finally {
    window.clearTimeout(timer);
  }
}

interface UploadResultPayload {
  status: number;
  ok: boolean;
  redirected: boolean;
  payload: (Partial<ExtractResumeResponse> & { error?: string; code?: string }) | null;
  isJson: boolean;
}

function uploadMultipartViaXhr(
  url: string,
  formData: FormData
): Promise<UploadResultPayload> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url, true);
    xhr.withCredentials = true;
    xhr.timeout = UPLOAD_TIMEOUT_MS;

    xhr.onload = () => {
      if (xhr.status === 0) {
        reject(new Error('XHR_TRANSPORT_BLOCKED'));
        return;
      }
      const { data, isJson } = parseJsonStringSafely<
        Partial<ExtractResumeResponse> & { error?: string; code?: string }
      >(xhr.responseText);
      resolve({
        status: xhr.status,
        ok: xhr.status >= 200 && xhr.status < 300,
        redirected: false,
        payload: data,
        isJson,
      });
    };

    xhr.onerror = () => {
      reject(new Error('XHR_NETWORK_ERROR'));
    };

    xhr.ontimeout = () => {
      reject(new Error('XHR_TIMEOUT'));
    };

    xhr.send(formData);
  });
}

export function AnalyzePage({ onAnalysisComplete, onAuthExpired }: AnalyzePageProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadInFlightRef = useRef(false);

  const [isDragging, setIsDragging] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [canRetryUpload, setCanRetryUpload] = useState(false);
  const [lastFailedFile, setLastFailedFile] = useState<File | null>(null);

  const [uploadedFileMeta, setUploadedFileMeta] = useState<{
    fileName: string;
    fileSize: number;
    wordCount: number;
    redactedItemsCount: number;
  } | null>(null);

  const [resumeText, setResumeText] = useState('');
  const [resumeMode, setResumeMode] = useState<'upload' | 'pasted'>('upload');

  const [jobTitle, setJobTitle] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [jobDescription, setJobDescription] = useState('');

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisStepLabel, setAnalysisStepLabel] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [canRetryAnalysis, setCanRetryAnalysis] = useState(false);

  const validateFileClientSide = (file: File): string | null => {
    const nameLower = file.name.toLowerCase();
    if (nameLower.endsWith('.doc')) {
      return 'Legacy .doc files are not supported. Please upload a valid PDF or DOCX file.';
    }
    const isPdf = nameLower.endsWith('.pdf') || file.type === 'application/pdf';
    const isDocx =
      nameLower.endsWith('.docx') ||
      file.type ===
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

    if (!isPdf && !isDocx) {
      return 'Please upload a valid PDF or DOCX file.';
    }
    if (file.size === 0) {
      return 'We could not extract readable text from this resume. Please try another file or paste your resume content.';
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      return 'Your resume exceeds the 5 MB file size limit.';
    }
    return null;
  };

  const processSelectedFile = async (file: File) => {
    if (uploadInFlightRef.current || isExtracting || isAnalyzing) return;

    setExtractError(null);
    setCanRetryUpload(false);
    setSubmitError(null);

    const validationError = validateFileClientSide(file);
    if (validationError) {
      setLastFailedFile(null);
      setExtractError(validationError);
      return;
    }

    uploadInFlightRef.current = true;
    setIsExtracting(true);
    setLastFailedFile(file);

    const uploadUrl = resolveApiUrl('/api/extract-resume');

    try {
      let fileBuffer: ArrayBuffer;
      try {
        // Read bytes upfront so clearing the file input never interrupts upload streaming
        fileBuffer = await file.arrayBuffer();
      } catch {
        setCanRetryUpload(true);
        setExtractError(
          'Could not read the selected file from your device. Please ensure the file is accessible and try again.'
        );
        return;
      }

      const mimeType =
        file.type ||
        (file.name.toLowerCase().endsWith('.pdf')
          ? 'application/pdf'
          : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');

      const uploadBlob = new Blob([fileBuffer], { type: mimeType });
      const formData = new FormData();
      formData.append('file', uploadBlob, file.name);

      let result: UploadResultPayload | null = null;
      let sawRedirect = false;
      let sawTimeout = false;

      // Attempt 1: Standard multipart FormData upload via fetch
      const fetchController = new AbortController();
      const fetchTimer = window.setTimeout(() => fetchController.abort(), UPLOAD_TIMEOUT_MS);
      try {
        const response = await fetch(uploadUrl, {
          method: 'POST',
          body: formData,
          credentials: 'same-origin',
          redirect: 'manual',
          signal: fetchController.signal,
        });

        if (response.type === 'opaqueredirect' || response.status === 0) {
          sawRedirect = true;
          console.warn('[upload] Multipart fetch intercepted by proxy redirect');
        } else {
          const { data, isJson } = await parseJsonResponseSafely<
            Partial<ExtractResumeResponse> & { error?: string; code?: string }
          >(response);
          result = {
            status: response.status,
            ok: response.ok,
            redirected: false,
            payload: data,
            isJson,
          };
        }
      } catch (fetchErr) {
        if (fetchErr instanceof DOMException && fetchErr.name === 'AbortError') {
          sawTimeout = true;
        }
        console.warn(
          '[upload] Primary multipart fetch failed, running diagnostic fallback:',
          fetchErr instanceof Error ? fetchErr.message : 'Network error'
        );
      } finally {
        window.clearTimeout(fetchTimer);
      }

      // Attempt 2: Direct XHR multipart upload (bypasses window.fetch wrappers if stalled/blocked)
      if (!result && !sawRedirect) {
        try {
          const xhrFormData = new FormData();
          xhrFormData.append('file', uploadBlob, file.name);
          result = await uploadMultipartViaXhr(uploadUrl, xhrFormData);
        } catch (xhrErr) {
          if (xhrErr instanceof Error && xhrErr.message === 'XHR_TIMEOUT') {
            sawTimeout = true;
          }
          console.warn(
            '[upload] XHR multipart fallback failed:',
            xhrErr instanceof Error ? xhrErr.message : 'Unknown'
          );
        }
      }

      // Attempt 3: Check backend health and, if healthy, use JSON base64 fallback
      if (!result && !sawRedirect) {
        const health = await checkUploadServerHealth();
        if (health === 'redirected') {
          sawRedirect = true;
        } else if (health === 'healthy') {
          const jsonController = new AbortController();
          const jsonTimer = window.setTimeout(
            () => jsonController.abort(),
            UPLOAD_TIMEOUT_MS
          );
          try {
            const jsonResponse = await fetch(uploadUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'same-origin',
              redirect: 'manual',
              signal: jsonController.signal,
              body: JSON.stringify({
                fileName: file.name,
                mimeType,
                dataBase64: arrayBufferToBase64(fileBuffer),
              }),
            });

            if (jsonResponse.type === 'opaqueredirect' || jsonResponse.status === 0) {
              sawRedirect = true;
            } else {
              const { data, isJson } = await parseJsonResponseSafely<
                Partial<ExtractResumeResponse> & { error?: string; code?: string }
              >(jsonResponse);
              result = {
                status: jsonResponse.status,
                ok: jsonResponse.ok,
                redirected: false,
                payload: data,
                isJson,
              };
            }
          } catch (jsonErr) {
            if (jsonErr instanceof DOMException && jsonErr.name === 'AbortError') {
              sawTimeout = true;
            }
            console.warn(
              '[upload] JSON base64 fallback failed while /api/health was healthy:',
              jsonErr instanceof Error ? jsonErr.message : 'Network error'
            );
          } finally {
            window.clearTimeout(jsonTimer);
          }
        } else if (health === 'unhealthy') {
          setCanRetryUpload(true);
          setExtractError(
            'The upload backend server returned an unhealthy status. Please wait a moment and click Retry Upload.'
          );
          return;
        } else {
          setCanRetryUpload(true);
          if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            setExtractError(
              'You appear to be offline. Please check your internet connection and click Retry Upload.'
            );
          } else if (sawTimeout) {
            setExtractError(
              'The upload request timed out while waiting for the server. Please click Retry Upload.'
            );
          } else {
            setExtractError(
              'Unable to reach the upload server. The backend service may be restarting or unavailable—please click Retry Upload.'
            );
          }
          return;
        }
      }

      if (sawRedirect) {
        setCanRetryUpload(true);
        setExtractError(
          'Your preview session expired or was redirected by the hosting proxy. Please refresh the page and try uploading again.'
        );
        return;
      }

      if (!result) {
        setCanRetryUpload(true);
        if (sawTimeout) {
          setExtractError(
            'The upload request timed out while communicating with the server. Please click Retry Upload.'
          );
        } else {
          setExtractError(
            'The upload request was blocked by browser security (CORS) or proxy settings while reaching the server. Please refresh or click Retry Upload.'
          );
        }
        return;
      }

      if (!result.ok) {
        console.warn(`[upload] Server returned HTTP ${result.status}`);
        if (result.status === 401) {
          onAuthExpired?.();
          setExtractError('Your session has expired. Please sign in again.');
          return;
        }
        if (result.status === 413) {
          setLastFailedFile(null);
          setCanRetryUpload(false);
          setExtractError(
            result.payload?.error ||
              (!result.isJson
                ? 'Your resume exceeds the server upload size limit (about 4.5 MB). Please upload a smaller PDF/DOCX or paste your resume content.'
                : 'Your resume exceeds the 5 MB file size limit.')
          );
          return;
        }
        if (result.status === 404) {
          setCanRetryUpload(true);
          setExtractError(
            'The resume upload endpoint (/api/extract-resume) was not found on the server. Please click Retry Upload.'
          );
          return;
        }
        if (result.status === 422) {
          setLastFailedFile(null);
          setCanRetryUpload(false);
          setExtractError(
            result.payload?.error ||
              'We could not extract readable text from this resume. Please try another file or paste your resume content.'
          );
          return;
        }
        if (result.status === 400) {
          const isStreamIssue =
            result.payload?.code === 'UPLOAD_STREAM_ERROR' ||
            result.payload?.code === 'UPLOAD_MIDDLEWARE_ERROR';
          setCanRetryUpload(isStreamIssue);
          if (!isStreamIssue) {
            setLastFailedFile(null);
          }
          setExtractError(
            result.payload?.error || 'Please upload a valid PDF or DOCX file.'
          );
          return;
        }

        setCanRetryUpload(true);
        setExtractError(
          result.payload?.error ||
            `Resume processing failed on the server (HTTP ${result.status}). Please click Retry Upload.`
        );
        return;
      }

      if (!result.isJson || !result.payload || !result.payload.text) {
        setCanRetryUpload(true);
        setExtractError(
          !result.isJson
            ? 'Received an unexpected non-JSON response from the upload server. Please click Retry Upload.'
            : 'We could not extract readable text from this resume. Please try another file or paste your resume content.'
        );
        return;
      }

      console.info(
        `[upload] Success status=${result.status} words=${result.payload.wordCount ?? 'unknown'}`
      );

      setResumeText(result.payload.text);
      setResumeMode('upload');
      setLastFailedFile(null);
      setCanRetryUpload(false);
      setUploadedFileMeta({
        fileName: result.payload.fileName || file.name,
        fileSize: result.payload.fileSize ?? file.size,
        wordCount: result.payload.wordCount ?? result.payload.text.split(/\s+/).length,
        redactedItemsCount: result.payload.redactedItemsCount ?? 0,
      });
    } catch (unexpectedErr) {
      console.error(
        '[upload] Unexpected client upload error:',
        unexpectedErr instanceof Error ? unexpectedErr.message : 'Unknown'
      );
      setCanRetryUpload(true);
      setExtractError(
        'An unexpected error occurred while uploading your resume. Please click Retry Upload.'
      );
    } finally {
      uploadInFlightRef.current = false;
      setIsExtracting(false);
    }
  };

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      void processSelectedFile(file);
    }
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isExtracting && !isAnalyzing) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (isExtracting || isAnalyzing) return;
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processSelectedFile(file);
    }
  };

  const handleRemoveFile = () => {
    setUploadedFileMeta(null);
    setResumeText('');
    setExtractError(null);
    setCanRetryUpload(false);
    setLastFailedFile(null);
    setSubmitError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handlePastedResumeChange = (value: string) => {
    setResumeText(value);
    setSubmitError(null);
    if (uploadedFileMeta) {
      if (!value.trim()) {
        setUploadedFileMeta(null);
        setResumeMode('pasted');
      }
    } else {
      setResumeMode('pasted');
    }
  };

  const handleAnalyzeSubmit = async () => {
    if (isAnalyzing || isExtracting) return;
    setSubmitError(null);
    setCanRetryAnalysis(false);

    const cleanResume = resumeText.trim();
    const cleanJd = jobDescription.trim();

    if (cleanResume.length < 80) {
      setSubmitError(
        'Please upload a PDF/DOCX resume or paste at least 80 characters of your resume content.'
      );
      return;
    }

    if (cleanJd.length < 60) {
      setSubmitError(
        'Please paste a target job description (at least 60 characters) to evaluate compatibility.'
      );
      return;
    }

    setIsAnalyzing(true);
    setAnalysisStepLabel('Minimizing personal contact details and preparing resume text...');

    const stepTimer1 = window.setTimeout(() => {
      setAnalysisStepLabel('Evaluating resume readiness and job compatibility...');
    }, 1500);
    const stepTimer2 = window.setTimeout(() => {
      setAnalysisStepLabel('Generating skill gap insights and tailored recommendations...');
    }, 4000);

    try {
      const response = await fetch(resolveApiUrl('/api/analyze'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          resumeText: cleanResume,
          jobDescription: cleanJd,
          jobTitle: jobTitle.trim(),
          companyName: companyName.trim(),
          fileName: uploadedFileMeta?.fileName || 'Pasted Resume',
          resumeSource: uploadedFileMeta ? 'upload' : 'pasted',
          priorRedactedCount: uploadedFileMeta?.redactedItemsCount ?? 0,
        }),
      });

      const { data: payload, isJson } = await parseJsonResponseSafely<
        | ApiSuccessResponse<CareerAnalysisReport>
        | ApiErrorResponse
        | (CareerAnalysisReport & { error?: string | { message?: string } })
      >(response);

      if (!response.ok) {
        if (response.status === 401) {
          onAuthExpired?.();
          setSubmitError('Your session has expired. Please sign in again.');
          return;
        }
        const isTransientStatus =
          response.status === 429 ||
          response.status === 502 ||
          response.status === 503 ||
          response.status === 504;
        setCanRetryAnalysis(isTransientStatus);

        if (payload && 'success' in payload && payload.success === false) {
          setSubmitError(payload.error.message);
          return;
        }
        if (payload && 'error' in payload) {
          const errMsg =
            typeof payload.error === 'string'
              ? payload.error
              : payload.error?.message;
          if (errMsg) {
            setSubmitError(errMsg);
            return;
          }
        }
        if (response.status === 404) {
          setSubmitError('Analysis service endpoint was not found on the server.');
        } else if (response.status === 429) {
          setSubmitError(
            'AI analysis rate limit was reached. Please wait a moment and try again.'
          );
        } else if (response.status === 503 || response.status === 504) {
          setSubmitError(
            'The AI analysis service is temporarily busy or timed out. Please try again in a few seconds.'
          );
        } else {
          setSubmitError(
            `AI analysis failed (server status ${response.status}). Please try again.`
          );
        }
        return;
      }

      if (!isJson || !payload) {
        setSubmitError(
          'The analysis server returned a non-JSON response. Please refresh the page and try again.'
        );
        return;
      }

      let report: CareerAnalysisReport | null = null;
      if ('success' in payload) {
        if (payload.success === false) {
          setSubmitError(payload.error.message);
          return;
        }
        report = payload.data;
      } else if ('id' in payload && typeof payload.id === 'string') {
        report = payload as CareerAnalysisReport;
      }

      const isValidReport =
        report !== null &&
        typeof report.id === 'string' &&
        typeof report.resumeReadinessScore === 'number' &&
        typeof report.jobMatchScore === 'number' &&
        Array.isArray(report.strengths) &&
        Array.isArray(report.matchedSkills) &&
        Array.isArray(report.missingSkills) &&
        Array.isArray(report.keywords) &&
        Array.isArray(report.improvementSuggestions);

      if (!isValidReport || !report) {
        setSubmitError(
          'The AI analysis data was incomplete or malformed. Please try running the analysis again.'
        );
        return;
      }

      onAnalysisComplete(report);
    } catch {
      setCanRetryAnalysis(true);
      setSubmitError(
        'Unable to reach the analysis server. Please check your connection and try again.'
      );
    } finally {
      window.clearTimeout(stepTimer1);
      window.clearTimeout(stepTimer2);
      setIsAnalyzing(false);
      setAnalysisStepLabel('');
    }
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 lg:py-12">
      <RevealOnScroll className="max-w-3xl">
        <p className="inline-block border-b border-indigo-200/90 pb-1 text-xs font-semibold tracking-wide text-indigo-700">
          AI Career Intelligence Workspace
        </p>
        <h1 className="mt-3 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl text-balance">
          Analyze Your Resume
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600 sm:text-base">
          Upload your resume and paste the target job description to generate a structured
          readiness score, skill gap breakdown, and tailored improvement suggestions.
        </p>
      </RevealOnScroll>

      {/* Main Two-Column Interface */}
      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* LEFT SECTION: RESUME UPLOAD */}
        <RevealOnScroll variant="mask" delayMs={60} className="lg:col-span-6">
          <section
            aria-labelledby="resume-upload-heading"
            className="relative h-full rounded-2xl border border-slate-200/90 bg-white/90 p-6 backdrop-blur-sm shadow-[0_14px_34px_-18px_rgba(15,23,42,0.12)] transition-all duration-300 md:hover:-translate-y-0.5 hover:border-indigo-200/80 hover:shadow-[0_20px_40px_-18px_rgba(79,70,229,0.14)]"
          >
            <div className="flex items-center justify-between gap-4">
              <h2
                id="resume-upload-heading"
                className="font-display text-lg font-semibold text-slate-900"
              >
                1. Your Resume
              </h2>
              <span className="text-xs font-medium text-slate-500">PDF or DOCX · Max 5 MB</span>
            </div>

            {/* Drag & Drop / Uploaded File State */}
            {!uploadedFileMeta ? (
              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`group mt-4 flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-all duration-200 ${
                  isDragging
                    ? 'border-indigo-500 bg-indigo-50/75 shadow-[inset_0_0_0_1px_rgba(99,102,241,0.28)]'
                    : 'border-slate-300/90 bg-slate-50/70 hover:border-indigo-400/80 hover:bg-indigo-50/20'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  onChange={handleFileInputChange}
                  className="sr-only"
                  id="resume-file-input"
                  disabled={isExtracting || isAnalyzing}
                />

                {isExtracting ? (
                  <div className="flex flex-col items-center py-2">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 shadow-xs">
                      <Loader2
                        className="h-6 w-6 animate-spin text-indigo-600"
                        aria-hidden="true"
                      />
                    </div>
                    <p className="mt-3 text-sm font-medium text-slate-800">
                      Extracting text from your resume...
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Validating document structure and removing contact details
                    </p>
                  </div>
                ) : (
                  <>
                    <div
                      className={`flex h-12 w-12 items-center justify-center rounded-xl border border-indigo-100 bg-gradient-to-br from-indigo-50 via-white to-blue-50 text-indigo-600 shadow-xs transition-transform duration-200 ${
                        isDragging
                          ? 'scale-110 -translate-y-1 text-indigo-700'
                          : 'group-hover:-translate-y-0.5 group-hover:scale-105'
                      }`}
                    >
                      <UploadCloud className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <p className="mt-3 text-sm font-semibold text-slate-900">
                      Drag and drop your resume here
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Supports text-based PDF and DOCX files up to 5 MB
                    </p>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isAnalyzing}
                      className="mt-4 inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-300 hover:bg-indigo-50/40 hover:text-indigo-700 hover:shadow-sm active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 cursor-pointer whitespace-nowrap"
                    >
                      Browse Files
                    </button>
                  </>
                )}
              </div>
            ) : (
              <motion.div
                initial={{ opacity: 0, y: 10, scale: 0.985 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.3, ease: EASE_OUT_EXPO }}
                className="mt-4 rounded-xl border border-indigo-100 bg-gradient-to-b from-slate-50/90 to-white p-4 shadow-xs"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-indigo-100 bg-indigo-50 text-indigo-700">
                      <FileText className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {uploadedFileMeta.fileName}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                        {formatBytes(uploadedFileMeta.fileSize)} · {uploadedFileMeta.wordCount}{' '}
                        words extracted
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isAnalyzing || isExtracting}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-all duration-150 hover:border-indigo-200 hover:bg-indigo-50/50 hover:text-indigo-700 active:scale-95 cursor-pointer whitespace-nowrap"
                    >
                      Replace
                    </button>
                    <button
                      type="button"
                      onClick={handleRemoveFile}
                      disabled={isAnalyzing || isExtracting}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-all duration-150 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 active:scale-95 cursor-pointer"
                      aria-label="Remove uploaded file"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  onChange={handleFileInputChange}
                  className="sr-only"
                  disabled={isExtracting || isAnalyzing}
                />
                <div className="mt-3 flex items-center gap-2 border-t border-slate-200/80 pt-3 text-xs font-medium text-emerald-700">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                  <span>Resume uploaded successfully. Your resume is ready for analysis.</span>
                </div>
                <div className="mt-2 flex items-center gap-2 text-xs text-slate-600">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                  <span>
                    {uploadedFileMeta.redactedItemsCount > 0
                      ? `${uploadedFileMeta.redactedItemsCount} personal contact item(s) automatically redacted for privacy.`
                      : 'Personal contact details are automatically minimized before AI analysis.'}
                  </span>
                </div>
              </motion.div>
            )}

          {extractError && (
            <div
              role="alert"
              className="mt-4 flex flex-col gap-3 rounded-lg border border-rose-200 bg-rose-50 p-3.5 text-xs leading-relaxed text-rose-800 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                <span>{extractError}</span>
              </div>
              {canRetryUpload && lastFailedFile && (
                <button
                  type="button"
                  onClick={() => void processSelectedFile(lastFailedFile)}
                  disabled={isExtracting || isAnalyzing}
                  className="inline-flex items-center gap-1.5 self-start rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100 whitespace-nowrap shrink-0 cursor-pointer sm:self-center"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Retry Upload</span>
                </button>
              )}
            </div>
          )}

            {/* Alternative Text Input */}
            <div className="mt-6 border-t border-slate-200/80 pt-5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="resume-text-input"
                  className="text-sm font-medium text-slate-800"
                >
                  Or paste your resume content here
                </label>
                <span className="text-xs text-slate-500 tabular-nums">
                  {resumeText.trim().length} chars
                </span>
              </div>
              <textarea
                id="resume-text-input"
                value={resumeText}
                onChange={(e) => handlePastedResumeChange(e.target.value)}
                disabled={isAnalyzing || isExtracting}
                rows={9}
                placeholder="Paste your education, skills, projects, internships, and experience here..."
                className="mt-2 w-full rounded-lg border border-slate-300/90 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 transition-all duration-200 hover:border-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-3 focus:ring-indigo-500/15 focus:shadow-[0_4px_16px_-6px_rgba(79,70,229,0.18)] disabled:bg-slate-50 disabled:text-slate-500"
              />
              <p className="mt-1.5 text-xs text-slate-500">
                Email addresses, phone numbers, and street addresses are automatically redacted
                before AI evaluation.
              </p>
            </div>
          </section>
        </RevealOnScroll>

        {/* RIGHT SECTION: TARGET JOB DESCRIPTION */}
        <RevealOnScroll variant="mask" delayMs={130} className="lg:col-span-6">
          <section
            aria-labelledby="job-description-heading"
            className="relative h-full rounded-2xl border border-slate-200/90 bg-white/90 p-6 backdrop-blur-sm shadow-[0_14px_34px_-18px_rgba(15,23,42,0.12)] transition-all duration-300 md:hover:-translate-y-0.5 hover:border-indigo-200/80 hover:shadow-[0_20px_40px_-18px_rgba(79,70,229,0.14)]"
          >
            <div className="flex items-center justify-between gap-4">
              <h2
                id="job-description-heading"
                className="font-display text-lg font-semibold text-slate-900"
              >
                2. Target Job Description
              </h2>
              <span className="text-xs font-medium text-slate-500">Role Requirements</span>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="job-title-input"
                  className="block text-sm font-medium text-slate-800"
                >
                  Job Title <span className="text-xs font-normal text-slate-500">(optional)</span>
                </label>
                <input
                  id="job-title-input"
                  type="text"
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  disabled={isAnalyzing}
                  placeholder="e.g. Software Engineering Intern"
                  className="mt-1.5 w-full rounded-lg border border-slate-300/90 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition-all duration-200 hover:border-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-3 focus:ring-indigo-500/15 focus:shadow-[0_4px_16px_-6px_rgba(79,70,229,0.18)] disabled:bg-slate-50"
                />
              </div>

              <div>
                <label
                  htmlFor="company-name-input"
                  className="block text-sm font-medium text-slate-800"
                >
                  Company Name{' '}
                  <span className="text-xs font-normal text-slate-500">(optional)</span>
                </label>
                <input
                  id="company-name-input"
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  disabled={isAnalyzing}
                  placeholder="e.g. Acme Tech"
                  className="mt-1.5 w-full rounded-lg border border-slate-300/90 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition-all duration-200 hover:border-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-3 focus:ring-indigo-500/15 focus:shadow-[0_4px_16px_-6px_rgba(79,70,229,0.18)] disabled:bg-slate-50"
                />
              </div>
            </div>

            <div className="mt-4">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="job-description-input"
                  className="block text-sm font-medium text-slate-800"
                >
                  Job Description <span className="text-rose-600">*</span>
                </label>
                <span className="text-xs text-slate-500 tabular-nums">
                  {jobDescription.trim().length} chars
                </span>
              </div>
              <textarea
                id="job-description-input"
                value={jobDescription}
                onChange={(e) => {
                  setJobDescription(e.target.value);
                  setSubmitError(null);
                }}
                disabled={isAnalyzing}
                rows={13}
                placeholder="Paste the job description of the role you are targeting..."
                className="mt-1.5 w-full rounded-lg border border-slate-300/90 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 transition-all duration-200 hover:border-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-3 focus:ring-indigo-500/15 focus:shadow-[0_4px_16px_-6px_rgba(79,70,229,0.18)] disabled:bg-slate-50"
              />
              <p className="mt-1.5 text-xs text-slate-500">
                Include responsibilities, required qualifications, and preferred skills for the
                most accurate match report.
              </p>
            </div>
          </section>
        </RevealOnScroll>
      </div>

      {/* Submission Error */}
      <AnimatePresence>
        {submitError && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
            role="alert"
            className="mt-6 flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50/95 p-4 text-sm text-rose-800 shadow-xs sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" aria-hidden="true" />
              <span>{submitError}</span>
            </div>
            {canRetryAnalysis && (
              <button
                type="button"
                onClick={() => void handleAnalyzeSubmit()}
                disabled={isAnalyzing || isExtracting}
                className="inline-flex items-center gap-1.5 self-start rounded-lg border border-rose-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-rose-800 transition-colors hover:bg-rose-100 active:scale-95 whitespace-nowrap shrink-0 cursor-pointer sm:self-center"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Retry Analysis</span>
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Action Bar & Loading Status */}
      <RevealOnScroll delayMs={180} className="mt-6">
        <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white/90 p-5 backdrop-blur-sm shadow-[0_14px_34px_-18px_rgba(15,23,42,0.12)]">
          <div className="flex flex-col items-stretch justify-between gap-4 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1 text-sm text-slate-600">
              {isAnalyzing ? (
                <div className="flex items-center gap-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-indigo-100 bg-indigo-50 text-indigo-600">
                    <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900">Running Career Intelligence Analysis</p>
                    <AnimatePresence mode="wait">
                      <motion.p
                        key={analysisStepLabel}
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.2 }}
                        className="text-xs text-slate-500"
                      >
                        {analysisStepLabel}
                      </motion.p>
                    </AnimatePresence>
                  </div>
                </div>
              ) : (
                <div>
                  <p className="font-medium text-slate-800">
                    Ready to evaluate your resume against this job description
                  </p>
                  <p className="text-xs text-slate-500">
                    Scores are AI-generated estimates grounded strictly in your submitted resume.
                  </p>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleAnalyzeSubmit}
              disabled={isAnalyzing || isExtracting}
              className="group inline-flex items-center justify-center gap-2.5 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-6 py-3 text-sm font-semibold text-white shadow-[0_10px_24px_-8px_rgba(79,70,229,0.55)] transition-all duration-200 hover:-translate-y-0.5 hover:from-indigo-700 hover:to-violet-700 hover:shadow-[0_14px_28px_-8px_rgba(79,70,229,0.65)] active:translate-y-0 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-75 disabled:shadow-none whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
            >
              {isAnalyzing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Analyzing...</span>
                </>
              ) : (
                <>
                  <span>Analyze My Resume</span>
                  <ArrowRight
                    className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1"
                    aria-hidden="true"
                  />
                </>
              )}
            </button>
          </div>

          {isAnalyzing && (
            <div
              aria-hidden="true"
              className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-slate-100"
            >
              <div className="app-shimmer-bar h-full w-2/5 rounded-full bg-gradient-to-r from-indigo-500 via-violet-500 to-blue-500" />
            </div>
          )}
        </div>
      </RevealOnScroll>
    </main>
  );
}
