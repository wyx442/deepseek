from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class UserRegisterRequest(BaseModel):
    username: str = Field(min_length=3, max_length=64)
    password: str = Field(min_length=6, max_length=128)

    @field_validator("username")
    @classmethod
    def strip_username(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 3:
            raise ValueError("用户名至少 3 个字符")
        return cleaned


class UserLoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=64)
    password: str = Field(min_length=1, max_length=128)

    @field_validator("username")
    @classmethod
    def strip_username(cls, value: str) -> str:
        return value.strip()


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    created_at: datetime


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserOut


class ConversationCreate(BaseModel):
    title: str | None = Field(default=None, max_length=60)

    @field_validator("title")
    @classmethod
    def clean_title(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class ConversationRename(BaseModel):
    title: str = Field(min_length=1, max_length=60)

    @field_validator("title")
    @classmethod
    def clean_title(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("标题不能为空")
        return cleaned


class MessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    conversation_id: int
    role: str
    content: str
    reasoning: str | None = None
    created_at: datetime


class ConversationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    created_at: datetime
    updated_at: datetime
    message_count: int = 0


class ModelOption(BaseModel):
    id: str
    label: str


class HealthResponse(BaseModel):
    status: str
    database: str
    model: str
    api_key_configured: bool
    models: list[ModelOption]
    default_model: str
    web_search_configured: bool
    web_search_provider: str
    thinking_enabled: bool


class ChatRequest(BaseModel):
    conversation_id: int | None = None
    content: str = Field(min_length=1)
    title_hint: str | None = Field(default=None, max_length=60)
    web_search: bool = False
    thinking: bool = False
    model: Literal["flash", "pro"] = "flash"

    @field_validator("content")
    @classmethod
    def clean_content(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("消息内容不能为空")
        return cleaned


class ChatResponse(BaseModel):
    conversation_id: int
    title: str
    message: MessageOut


class StreamChatRequest(ChatRequest):
    model: Literal["flash", "pro"] = "flash"
