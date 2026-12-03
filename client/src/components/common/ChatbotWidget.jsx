import React, { useState, useEffect, useRef } from "react";
import { apiRequest } from "../../api/apiClient";
import { ChatMarkdown } from "./ChatMarkdown";

const INITIAL_BOT_MESSAGE = {
  id: "welcome",
  sender: "bot",
  isWelcome: true,
};

export const ChatbotWidget = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState([INITIAL_BOT_MESSAGE]);
  const [sending, setSending] = useState(false);
  const contentRef = useRef(null);

  useEffect(() => {
    const handleToggleEvent = () => {
      setIsOpen((prev) => !prev);
    };
    window.addEventListener("toggle-ai-chat", handleToggleEvent);
    return () => window.removeEventListener("toggle-ai-chat", handleToggleEvent);
  }, []);

  useEffect(() => {
    if (contentRef.current) {
      contentRef.current.scrollTop = contentRef.current.scrollHeight;
    }
  }, [messages, isOpen, sending]);

  const toggleAIChat = () => {
    setIsOpen((prev) => !prev);
  };

  const clearChat = () => {
    setMessages([INITIAL_BOT_MESSAGE]);
  };

  const handleSendMessage = async () => {
    const trimmed = input.trim();
    if (!trimmed || sending) return;

    const userMsg = {
      id: `user-${Date.now()}`,
      sender: "user",
      text: trimmed,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setSending(true);

    try {
      const response = await apiRequest("/chat/gemini", {
        method: "POST",
        body: JSON.stringify({ message: trimmed }),
      });
      const reply =
        response?.data?.reply ||
        "Mình chưa tạo được phản hồi phù hợp. Bạn thử hỏi lại giúp mình nhé.";
      setMessages((prev) => [
        ...prev,
        {
          id: `bot-${Date.now()}`,
          sender: "bot",
          text: reply,
        },
      ]);
    } catch (error) {
      const fallbackMessage = "Xin lỗi, trợ lý AI hiện tạm thời không khả dụng. Vui lòng thử lại sau.";
      const friendlyMessage = [
        "Trợ lý AI đang bận. Vui lòng thử lại sau ít phút.",
        "Trợ lý AI phản hồi chậm. Vui lòng thử lại sau.",
      ].includes(error?.message) ? error.message : fallbackMessage;
      setMessages((prev) => [
        ...prev,
        {
          id: `bot-err-${Date.now()}`,
          sender: "bot",
          text: friendlyMessage,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === "Enter") {
      handleSendMessage();
    }
  };

  return (
    <>
      <button
        type="button"
        id="chat-float-btn"
        className="chat-float-btn"
        onClick={toggleAIChat}
        title="Chat với AI"
        style={{ display: isOpen ? "none" : "flex" }}
      >
        <i className="bi bi-chat-dots-fill"></i>
        <span className="chat-badge">AI</span>
      </button>

      <div id="ai-chat-box" className={`chat-box ${isOpen ? "show" : ""}`}>
        <div className="chat-header">
          <div className="chat-header-left">
            <div className="chat-bot-avatar">
              <i className="bi bi-robot"></i>
            </div>
            <div className="chat-header-info">
              <div className="chat-brand">
                <span className="chat-title">RIPT AI</span>
                <span className="chat-subtitle">Trợ lý tìm phòng trọ thông minh</span>
              </div>
            </div>
          </div>
          <div className="chat-header-actions">
            <button
              type="button"
              onClick={clearChat}
              className="chat-action-btn"
              title="Xóa lịch sử"
            >
              <i className="bi bi-trash3"></i>
            </button>
            <button
              type="button"
              onClick={toggleAIChat}
              className="chat-action-btn"
              title="Đóng"
            >
              <i className="bi bi-x-lg"></i>
            </button>
          </div>
        </div>

        <div id="chat-content" className="chat-content" ref={contentRef}>
          {messages.map((msg) =>
            msg.isWelcome ? (
              <div key={msg.id} className="chat-message bot-message">
                <div className="message-avatar">
                  <i className="bi bi-robot"></i>
                </div>
                <div className="message-text">
                  <p className="welcome-greeting">Xin chào! 👋</p>
                  <p>Mình là trợ lý AI của RIPT Rental. Mình có thể giúp bạn tìm phòng trọ phù hợp, so sánh giá và giải đáp các thắc mắc về thuê phòng.</p>
                  <p><strong>Bạn có thể hỏi mình về:</strong></p>
                  <ul>
                    <li>Tìm phòng theo khu vực và ngân sách.</li>
                    <li>So sánh giá thuê, diện tích và tiện nghi.</li>
                    <li>Tìm hiểu quy trình đặt phòng và ký hợp đồng.</li>
                  </ul>
                  <p>Bạn đang tìm phòng ở khu vực nào?</p>
                </div>
              </div>
            ) : msg.sender === "user" ? (
              <div key={msg.id} className="chat-message user-message">
                <div className="message-avatar">
                  <i className="bi bi-person-fill"></i>
                </div>
                <div className="message-text">{msg.text}</div>
              </div>
            ) : (
              <div key={msg.id} className="chat-message bot-message">
                <div className="message-avatar">
                  <i className="bi bi-robot"></i>
                </div>
                <div className="message-text chat-response">
                  <ChatMarkdown content={msg.text}/>
                </div>
              </div>
            )
          )}

          {sending && (
            <div className="chat-message bot-message">
              <div className="message-avatar">
                <i className="bi bi-robot"></i>
              </div>
              <div className="message-text">AI đang trả lời...</div>
            </div>
          )}
        </div>

        <div className="chat-input-area">
          <input
            type="text"
            id="chat-input"
            className="chat-input"
            placeholder="Nhập tin nhắn..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyPress={handleKeyPress}
          />
          <button
            type="button"
            onClick={handleSendMessage}
            className="chat-send-btn"
          >
            <i className="bi bi-send-fill"></i>
          </button>
        </div>
      </div>
    </>
  );
};
