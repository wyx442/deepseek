from datetime import datetime

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from . import models, schemas

DEFAULT_TITLE = "新的对话"
MAX_TITLE_LENGTH = 60


def get_user_by_username(db: Session, username: str) -> models.User | None:
    return db.scalar(select(models.User).where(models.User.username == username))


def get_user_by_id(db: Session, user_id: int) -> models.User | None:
    return db.get(models.User, user_id)


def create_user(db: Session, username: str, password_hash: str) -> models.User:
    user = models.User(username=username, password_hash=password_hash)
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def list_conversations(db: Session, user_id: int, limit: int = 200) -> list[schemas.ConversationOut]:
    rows = db.execute(
        select(models.Conversation, func.count(models.Message.id))
        .outerjoin(models.Message, models.Message.conversation_id == models.Conversation.id)
        .where(models.Conversation.user_id == user_id)
        .group_by(models.Conversation.id)
        .order_by(models.Conversation.updated_at.desc(), models.Conversation.id.desc())
        .limit(limit)
    ).all()
    result: list[schemas.ConversationOut] = []
    for conversation, count in rows:
        result.append(
            schemas.ConversationOut(
                id=conversation.id,
                title=conversation.title,
                created_at=conversation.created_at,
                updated_at=conversation.updated_at,
                message_count=int(count or 0)
            )
        )
    return result


def create_conversation(db: Session, user_id: int, title: str | None = None) -> models.Conversation:
    conversation = models.Conversation(
        user_id=user_id,
        title=(title or DEFAULT_TITLE)[:MAX_TITLE_LENGTH]
    )
    db.add(conversation)
    db.commit()
    db.refresh(conversation)
    return conversation


def get_conversation(db: Session, conversation_id: int, user_id: int) -> models.Conversation | None:
    conversation = db.get(models.Conversation, conversation_id)
    if conversation is None or conversation.user_id != user_id:
        return None
    return conversation


def rename_conversation(db: Session, conversation: models.Conversation, title: str) -> models.Conversation:
    conversation.title = title[:MAX_TITLE_LENGTH]
    conversation.updated_at = datetime.now()
    db.commit()
    db.refresh(conversation)
    return conversation


def delete_conversation(db: Session, conversation: models.Conversation) -> None:
    db.delete(conversation)
    db.commit()


def list_messages(db: Session, conversation_id: int) -> list[models.Message]:
    return list(
        db.scalars(
            select(models.Message)
            .where(models.Message.conversation_id == conversation_id)
            .order_by(models.Message.id.asc())
        ).all()
    )


def add_message(
    db: Session,
    conversation_id: int,
    role: str,
    content: str,
    reasoning: str | None = None
) -> models.Message:
    message = models.Message(
        conversation_id=conversation_id,
        role=role,
        content=content,
        reasoning=reasoning
    )
    db.add(message)
    conversation = db.get(models.Conversation, conversation_id)
    if conversation is not None:
        conversation.updated_at = datetime.now()
    db.commit()
    db.refresh(message)
    return message


def build_history(db: Session, conversation_id: int, limit: int) -> list[dict]:
    messages = list(
        db.scalars(
            select(models.Message)
            .where(models.Message.conversation_id == conversation_id)
            .order_by(models.Message.id.desc())
            .limit(limit)
        ).all()
    )
    messages.reverse()
    history: list[dict] = []
    for message in messages:
        if message.role not in ("user", "assistant"):
            continue
        if not message.content:
            continue
        history.append({"role": message.role, "content": message.content})
    return history


def make_title(content: str) -> str:
    cleaned = " ".join(content.split())
    if not cleaned:
        return DEFAULT_TITLE
    if len(cleaned) <= 24:
        return cleaned
    return cleaned[:24] + "…"
