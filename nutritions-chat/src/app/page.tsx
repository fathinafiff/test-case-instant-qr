"use client";

import { ChangeEvent, FormEvent, useMemo, useRef, useState } from "react";
import { Camera, ImagePlus, Loader2, MessageCircle, Send, Sparkles, X } from "lucide-react";
import Image from "next/image";

import { CHAT_MODELS, DEFAULT_MODEL } from "@/lib/models";
import type { ChatMessage, FoodChatResponse, NutritionLabel } from "@/lib/nutrition";

type Status = "idle" | "loading" | "ready" | "error";

const starterPrompts = [
  "What is the healthiest part of this meal?",
  "How could I make this higher protein?",
  "Is this a good choice before a workout?",
];

function readFileAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read image."));
    reader.readAsDataURL(file);
  });
}

function NutritionFacts({ label }: { label: NutritionLabel | null }) {
  if (!label) {
    return (
      <div className="empty-state">
        <Camera size={32} />
        <p>Upload a food photo to generate an estimated Nutrition Facts label.</p>
      </div>
    );
  }

  return (
    <section className="nutrition-label" aria-label="Nutrition facts label">
      <div className="label-title">Nutrition Facts</div>
      <div className="label-meta">
        <strong>{label.foodName}</strong>
        <span>Serving size {label.servingSize}</span>
        <span>{label.servingsPerContainer} serving per container</span>
      </div>
      <div className="label-divider thick" />
      <div className="calories-row">
        <span>Calories</span>
        <strong>{label.calories}</strong>
      </div>
      <div className="label-divider medium" />
      <div className="daily-value">% Daily Value*</div>
      <div className="facts-list">
        {label.facts.map((fact) => (
          <div className="fact-row" key={fact.label}>
            <span>
              <strong>{fact.label}</strong> {fact.amount}
            </span>
            <strong>{fact.dailyValue}</strong>
          </div>
        ))}
      </div>
      <div className="label-divider" />
      <p className="label-footnote">
        *Estimated from the image and live nutrition context. Values can vary by brand, recipe, and portion.
      </p>
      <div className="confidence-row">
        <span>Confidence</span>
        <strong>{label.confidence}</strong>
      </div>
    </section>
  );
}

function ChatText({ content }: { content: string }) {
  const renderInline = (text: string) =>
    text.split(/(\*\*[^*]+\*\*)/g).map((part, partIndex) => {
      if (part.startsWith("**") && part.endsWith("**")) {
        return <strong key={`${part}-${partIndex}`}>{part.slice(2, -2)}</strong>;
      }

      return <span key={`${part}-${partIndex}`}>{part}</span>;
    });

  return (
    <>
      {content.split(/\n{2,}/).map((block, blockIndex) => {
        const lines = block.split("\n").filter(Boolean);
        const isList = lines.every((line) => line.trim().startsWith("- "));

        if (isList) {
          return (
            <ul key={`${block.slice(0, 24)}-${blockIndex}`}>
              {lines.map((line, lineIndex) => (
                <li key={`${line.slice(0, 24)}-${lineIndex}`}>{renderInline(line.trim().slice(2))}</li>
              ))}
            </ul>
          );
        }

        return <p key={`${block.slice(0, 24)}-${blockIndex}`}>{renderInline(block)}</p>;
      })}
    </>
  );
}

function InsightPanel({ label }: { label: NutritionLabel | null }) {
  if (!label) {
    return null;
  }

  return (
    <section className="insight-panel">
      <div>
        <h2>Assumptions</h2>
        <ul>
          {label.assumptions.length ? label.assumptions.map((item) => <li key={item}>{item}</li>) : <li>Portion and recipe details were estimated from the photo.</li>}
        </ul>
      </div>
      <div>
        <h2>Likely Ingredients</h2>
        <div className="chips">
          {label.ingredientsLikely.length ? label.ingredientsLikely.map((item) => <span key={item}>{item}</span>) : <span>Unknown</span>}
        </div>
      </div>
      {label.sources.length > 0 ? (
        <div>
          <h2>Sources</h2>
          <ul>
            {label.sources.map((source) => <li key={source}>{source}</li>)}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

export default function Home() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [imageDataUrl, setImageDataUrl] = useState("");
  const [imageMetadata, setImageMetadata] = useState<{ name: string; mimeType: string; sizeBytes: number } | null>(null);
  const [fileName, setFileName] = useState("");
  const [sessionId, setSessionId] = useState<string>();
  const [model, setModel] = useState(DEFAULT_MODEL);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [label, setLabel] = useState<NutritionLabel | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [loadingMode, setLoadingMode] = useState<"analysis" | "chat">("analysis");
  const [error, setError] = useState("");

  const canSend = useMemo(() => Boolean(input.trim()) && status !== "loading" && Boolean(imageDataUrl || messages.length), [imageDataUrl, input, messages.length, status]);

  async function callChat(nextMessages: ChatMessage[], includeImage: boolean) {
    setLoadingMode(includeImage ? "analysis" : "chat");
    setStatus("loading");
    setError("");

    const response = await fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        sessionId,
        imageDataUrl: includeImage ? imageDataUrl : undefined,
        image: includeImage ? imageMetadata : undefined,
        messages: nextMessages,
        model,
      }),
    });

    const data = (await response.json()) as FoodChatResponse & { error?: string };

    if (!response.ok) {
      throw new Error(data.error || "The nutrition chat request failed.");
    }

    if (data.label) {
      setLabel(data.label);
    }

    if (data.sessionId) {
      setSessionId(data.sessionId);
    }

    setMessages([...nextMessages, { role: "assistant", content: data.reply }]);
    setStatus("ready");
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];

    if (!file) {
      return;
    }

    if (!file.type.startsWith("image/")) {
      setError("Please upload an image file.");
      setStatus("error");
      return;
    }

    try {
      const dataUrl = await readFileAsDataUrl(file);
      setImageDataUrl(dataUrl);
      setImageMetadata({
        name: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
      });
      setFileName(file.name);
      setSessionId(undefined);
      setLabel(null);
      setMessages([]);
      setInput("");
      setStatus("idle");
      setError("");
    } catch (readError) {
      setError(readError instanceof Error ? readError.message : "Could not read image.");
      setStatus("error");
    }
  }

  async function analyzeImage() {
    if (!imageDataUrl) {
      setError("Upload a food image first.");
      setStatus("error");
      return;
    }

    const firstMessage: ChatMessage = {
      role: "user",
      content: "Analyze this food photo. Identify the food, estimate the serving, produce an FDA-style nutrition label, and start a helpful conversation about it.",
    };

    setMessages([firstMessage]);

    try {
      await callChat([firstMessage], true);
    } catch (chatError) {
      setError(chatError instanceof Error ? chatError.message : "Could not analyze the image.");
      setStatus("error");
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!canSend) {
      return;
    }

    const nextMessages: ChatMessage[] = [...messages, { role: "user", content: input.trim() }];
    setMessages(nextMessages);
    setInput("");

    try {
      await callChat(nextMessages, false);
    } catch (chatError) {
      setError(chatError instanceof Error ? chatError.message : "Could not send message.");
      setStatus("error");
    }
  }

  function clearImage() {
    setImageDataUrl("");
    setImageMetadata(null);
    setFileName("");
    setSessionId(undefined);
    setLabel(null);
    setMessages([]);
    setInput("");
    setStatus("idle");
    setError("");

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  function applyStarterPrompt(prompt: string) {
    setInput(prompt);
  }

  return (
    <main className="app-shell">
      <section className="workspace">
        <div className="topbar">
          <div>
            <p className="eyebrow">Food Webapp</p>
            <h1>Nutrition chat from a plate photo</h1>
          </div>
          <label className="model-select">
            <span>Model</span>
            <select value={model} onChange={(event) => setModel(event.target.value)}>
              {CHAT_MODELS.map((item) => (
                <option value={item.id} key={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="main-grid">
          <section className="left-pane">
            <div className="upload-panel">
              {imageDataUrl ? (
                <div className="preview-wrap">
                  <Image src={imageDataUrl} alt="Uploaded food" fill sizes="(max-width: 980px) 100vw, 38vw" />
                  <button className="icon-button remove-button" type="button" onClick={clearImage} aria-label="Remove image">
                    <X size={18} />
                  </button>
                </div>
              ) : (
                <button className="upload-dropzone" type="button" onClick={() => fileInputRef.current?.click()}>
                  <ImagePlus size={34} />
                  <span>Upload food photo</span>
                </button>
              )}
              <input ref={fileInputRef} className="sr-only" type="file" accept="image/*" onChange={handleFileChange} />
              <div className="upload-actions">
                <button className="secondary-button" type="button" onClick={() => fileInputRef.current?.click()}>
                  <ImagePlus size={17} />
                  {imageDataUrl ? "Change image" : "Choose image"}
                </button>
                <button className="primary-button" type="button" onClick={analyzeImage} disabled={!imageDataUrl || status === "loading"}>
                  {status === "loading" ? <Loader2 className="spin" size={17} /> : <Sparkles size={17} />}
                  Analyze
                </button>
              </div>
              {fileName ? <p className="file-name">{fileName}</p> : null}
              {error ? <p className="error-message">{error}</p> : null}
            </div>

            <NutritionFacts label={label} />
            <InsightPanel label={label} />
          </section>

          <section className="chat-pane">
            <div className="chat-header">
              <MessageCircle size={20} />
              <div>
                <h2>Conversation</h2>
                <p>Ask about tradeoffs, swaps, portions, macros, or timing.</p>
              </div>
            </div>

            <div className="messages" aria-live="polite">
              {messages.length === 0 ? (
                <div className="chat-empty">
                  <p>Upload a meal and start with the nutrition label. Follow-ups stay conversational.</p>
                  <div className="prompt-row">
                    {starterPrompts.map((prompt) => (
                      <button type="button" key={prompt} onClick={() => applyStarterPrompt(prompt)}>
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.filter((message, index) => !(index === 0 && message.role === "user" && message.content.startsWith("Analyze this food photo."))).map((message, index) => (
                  <div className={`message ${message.role}`} key={`${message.role}-${index}`}>
                    <ChatText content={message.content} />
                  </div>
                ))
              )}
              {status === "loading" ? (
                <div className="message assistant pending">
                  <Loader2 className="spin" size={16} />
                  <p>{loadingMode === "analysis" ? "Checking the image and nutrition context..." : "Thinking through your question..."}</p>
                </div>
              ) : null}
            </div>

            <form className="composer" onSubmit={handleSubmit}>
              <input
                value={input}
                onChange={(event) => setInput(event.target.value)}
                placeholder={imageDataUrl ? "Ask about this food..." : "Upload an image first..."}
              />
              <button className="icon-button send-button" type="submit" disabled={!canSend} aria-label="Send message">
                <Send size={18} />
              </button>
            </form>
          </section>
        </div>
      </section>
    </main>
  );
}
