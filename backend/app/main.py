import asyncio
import json
import logging
from contextlib import asynccontextmanager

import httpx
from fastapi import Depends, FastAPI, HTTPException, Query, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import text
from sqlalchemy.orm import Session

from . import crud, models, schemas, security, web_search
from .config import settings
from .database import Base, SessionLocal, engine, get_db
from .deepseek_client import UpstreamError, build_messages, chat_completion, stream_chat_completion

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
logger = logging.getLogger("deepseek.chat")

bearer_scheme = HTTPBearer(auto_error=False)


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        Base.metadata.create_all(bind=engine)
        logger.info("数据库结构校验完成")
    except Exception as error:
        logger.warning("数据库初始化失败: %s", error)
    yield


app = FastAPI(title=settings.app_name, version=settings.app_version, lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list or ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)


def unauthorized(detail: str = "登录状态已失效，请重新登录") -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=detail,
        headers={"WWW-Authenticate": "Bearer"}
    )


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db)
) -> models.User:
    if credentials is None or not credentials.credentials:
        raise unauthorized("缺少登录凭据，请先登录")
    try:
        payload = security.decode_access_token(credentials.credentials)
    except ValueError as error:
        raise unauthorized(str(error)) from error
    user_id = payload.get("sub")
    if not user_id:
        raise unauthorized()
    try:
        user = crud.get_user_by_id(db, int(user_id))
    except (TypeError, ValueError) as error:
        raise unauthorized() from error
    if user is None:
        raise unauthorized()
    return user


def load_conversation(db: Session, conversation_id: int, user: models.User) -> models.Conversation:
    conversation = crud.get_conversation(db, conversation_id, user.id)
    if conversation is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="会话不存在")
    return conversation


def sse(event: dict) -> str:
    return "data: " + json.dumps(event, ensure_ascii=False) + "\n\n"


@app.get("/api/health", response_model=schemas.HealthResponse)
def health() -> schemas.HealthResponse:
    database_state = "ok"
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
    except Exception as error:
        logger.warning("数据库连接失败: %s", error)
        database_state = "error"
    return schemas.HealthResponse(
        status="ok",
        database=database_state,
        model=settings.resolve_model(settings.default_model_alias),
        api_key_configured=settings.api_key_configured,
        models=[schemas.ModelOption(**item) for item in settings.model_options()],
        default_model=settings.default_model_alias,
        web_search_configured=settings.web_search_configured,
        web_search_provider=settings.web_search_provider,
        thinking_enabled=settings.thinking_enabled
    )


@app.post("/api/auth/register", response_model=schemas.AuthResponse, status_code=status.HTTP_201_CREATED)
def register(payload: schemas.UserRegisterRequest, db: Session = Depends(get_db)) -> schemas.AuthResponse:
    if crud.get_user_by_username(db, payload.username) is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="用户名已被占用")
    user = crud.create_user(db, payload.username, security.hash_password(payload.password))
    token = security.create_access_token(user.id, user.username)
    return schemas.AuthResponse(
        access_token=token,
        expires_in=settings.jwt_expire_minutes * 60,
        user=schemas.UserOut.model_validate(user)
    )


@app.post("/api/auth/login", response_model=schemas.AuthResponse)
def login(payload: schemas.UserLoginRequest, db: Session = Depends(get_db)) -> schemas.AuthResponse:
    user = crud.get_user_by_username(db, payload.username)
    if user is None or not security.verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="用户名或密码不正确")
    token = security.create_access_token(user.id, user.username)
    return schemas.AuthResponse(
        access_token=token,
        expires_in=settings.jwt_expire_minutes * 60,
        user=schemas.UserOut.model_validate(user)
    )


@app.get("/api/auth/me", response_model=schemas.UserOut)
def current_user(user: models.User = Depends(get_current_user)) -> schemas.UserOut:
    return schemas.UserOut.model_validate(user)


@app.get("/api/conversations", response_model=list[schemas.ConversationOut])
def list_conversations(
    limit: int = Query(default=200, ge=1, le=500),
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
) -> list[schemas.ConversationOut]:
    return crud.list_conversations(db, user.id, limit)


@app.post("/api/conversations", response_model=schemas.ConversationOut, status_code=status.HTTP_201_CREATED)
def create_conversation(
    payload: schemas.ConversationCreate | None = None,
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
) -> schemas.ConversationOut:
    title = payload.title if payload else None
    conversation = crud.create_conversation(db, user.id, title)
    return schemas.ConversationOut.model_validate(conversation)


@app.patch("/api/conversations/{conversation_id}", response_model=schemas.ConversationOut)
def rename_conversation(
    conversation_id: int,
    payload: schemas.ConversationRename,
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
) -> schemas.ConversationOut:
    conversation = load_conversation(db, conversation_id, user)
    updated = crud.rename_conversation(db, conversation, payload.title)
    return schemas.ConversationOut.model_validate(updated)


@app.delete("/api/conversations/{conversation_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_conversation(
    conversation_id: int,
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
) -> None:
    conversation = load_conversation(db, conversation_id, user)
    crud.delete_conversation(db, conversation)


@app.get("/api/conversations/{conversation_id}/messages", response_model=list[schemas.MessageOut])
def list_messages(
    conversation_id: int,
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
) -> list[schemas.MessageOut]:
    load_conversation(db, conversation_id, user)
    return [schemas.MessageOut.model_validate(item) for item in crud.list_messages(db, conversation_id)]


def prepare_conversation(
    db: Session,
    user: models.User,
    payload: schemas.ChatRequest
) -> tuple[models.Conversation, bool]:
    if payload.conversation_id is None:
        conversation = crud.create_conversation(db, user.id, payload.title_hint or crud.make_title(payload.content))
        return conversation, True
    conversation = load_conversation(db, payload.conversation_id, user)
    is_first = not crud.list_messages(db, conversation.id)
    if is_first and payload.title_hint:
        conversation = crud.rename_conversation(db, conversation, payload.title_hint)
    return conversation, is_first


@app.post("/api/chat", response_model=schemas.ChatResponse)
async def chat(
    payload: schemas.ChatRequest,
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
) -> schemas.ChatResponse:
    conversation, is_first = prepare_conversation(db, user, payload)
    if is_first or conversation.title == crud.DEFAULT_TITLE:
        conversation = crud.rename_conversation(db, conversation, payload.title_hint or crud.make_title(payload.content))
    crud.add_message(db, conversation.id, "user", payload.content)

    search_context = ""
    if payload.web_search:
        results, notice = await web_search.safe_search(payload.content)
        if notice == "web_search_unconfigured":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="联网搜索未配置检索凭据，请在 backend/.env 中补充 WEB_SEARCH_ENDPOINT 与 WEB_SEARCH_API_KEY"
            )
        search_context = web_search.format_context(results)

    history = crud.build_history(db, conversation.id, settings.max_history_messages)
    messages = build_messages(history, search_context)
    model_name = settings.resolve_model(payload.model)
    try:
        answer, reasoning = await chat_completion(messages, model=model_name, thinking=payload.thinking)
    except UpstreamError as error:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=error.message) from error

    message = crud.add_message(db, conversation.id, "assistant", answer, reasoning or None)
    return schemas.ChatResponse(
        conversation_id=conversation.id,
        title=conversation.title,
        message=schemas.MessageOut.model_validate(message)
    )


@app.post("/api/chat/stream")
async def chat_stream(
    request: Request,
    payload: schemas.StreamChatRequest,
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db)
) -> StreamingResponse:
    conversation, is_first = prepare_conversation(db, user, payload)
    if is_first or conversation.title == crud.DEFAULT_TITLE:
        conversation = crud.rename_conversation(db, conversation, payload.title_hint or crud.make_title(payload.content))

    conversation_id = conversation.id
    title = conversation.title
    crud.add_message(db, conversation_id, "user", payload.content)

    history = crud.build_history(db, conversation_id, settings.max_history_messages)
    model_name = settings.resolve_model(payload.model)
    model_label = "v4 pro" if payload.model == "pro" else "flash"
    thinking = bool(payload.thinking)

    search_notice: dict | None = None
    search_context = ""
    if payload.web_search:
        results, notice_code = await web_search.safe_search(payload.content)
        if notice_code == "web_search_unconfigured":
            search_notice = {
                "type": "notice",
                "code": "web_search_unconfigured",
                "message": "联网搜索未配置检索凭据，本次回答不使用联网检索，可在 backend/.env 中补充 WEB_SEARCH_ENDPOINT 与 WEB_SEARCH_API_KEY"
            }
        elif notice_code == "web_search_failed":
            search_notice = {
                "type": "notice",
                "code": "web_search_failed",
                "message": "联网检索失败，已按普通回答处理"
            }
        elif notice_code == "web_search_empty":
            search_notice = {
                "type": "notice",
                "code": "web_search_empty",
                "message": "联网检索未返回可用结果，已按普通回答处理"
            }
        else:
            search_context = web_search.format_context(results)

    thinking_notice: dict | None = None
    if thinking and not settings.thinking_enabled:
        thinking_notice = {
            "type": "notice",
            "code": "thinking_unconfigured",
            "message": "当前未配置深度思考参数，本次回答不会返回思考过程，可在 backend/.env 中设置 DEEPSEEK_THINKING_FIELD"
        }

    messages = build_messages(history, search_context)

    async def event_stream():
        text_parts: list[str] = []
        reasoning_parts: list[str] = []
        message_id: int | None = None
        saved = False
        cancelled = False
        error_event: dict | None = None

        yield sse({
            "type": "meta",
            "conversation_id": conversation_id,
            "title": title,
            "model_label": model_label,
            "thinking": thinking,
            "web_search": bool(payload.web_search)
        })
        if search_notice:
            yield sse(search_notice)
        if thinking_notice:
            yield sse(thinking_notice)

        try:
            async for kind, piece in stream_chat_completion(
                messages,
                model=model_name,
                thinking=thinking
            ):
                if kind == "reasoning":
                    if not thinking:
                        continue
                    reasoning_parts.append(piece)
                    yield sse({"type": "reasoning", "delta": piece})
                else:
                    text_parts.append(piece)
                    yield sse({"type": "delta", "delta": piece})
                if await request.is_disconnected():
                    cancelled = True
                    break
        except UpstreamError as error:
            code = "missing_api_key" if error.status == 401 else "upstream_error"
            error_event = {"type": "error", "code": code, "message": error.message}
        except (httpx.HTTPError, asyncio.TimeoutError) as error:
            error_event = {"type": "error", "code": "upstream_error", "message": f"上游连接失败：{error}"}
        except asyncio.CancelledError:
            cancelled = True
        finally:
            answer = "".join(text_parts)
            reasoning_text = "".join(reasoning_parts)
            if answer.strip() or reasoning_text.strip():
                try:
                    with SessionLocal() as session:
                        message = crud.add_message(
                            session,
                            conversation_id,
                            "assistant",
                            answer,
                            reasoning_text or None
                        )
                        message_id = message.id
                        saved = True
                except Exception as error:
                    logger.warning("保存回答失败: %s", error)

        if cancelled:
            raise asyncio.CancelledError()

        if error_event:
            yield sse(error_event)

        yield sse({
            "type": "done",
            "conversation_id": conversation_id,
            "title": title,
            "message_id": message_id,
            "interrupted": cancelled,
            "saved": saved
        })

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache, no-transform",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no"
        }
    )
