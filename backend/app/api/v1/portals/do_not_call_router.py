"""Client-facing Do Not Call list: see, add and remove numbers the AI agent must never ring."""
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel

from app.core.auth import get_current_tenant_auth, resolve_tenant_scope
from app.services.tenant import do_not_call

router = APIRouter(prefix="/api/v1/tenant/do-not-call", tags=["Do Not Call"])


class AddNumbers(BaseModel):
    phones: List[str]
    note: str = ""
    tenant_id: Optional[str] = None


@router.get("")
def list_numbers(search: str = Query("", max_length=20), limit: int = Query(100, ge=1, le=500),
                 tenant_id: Optional[str] = Query(None), auth: Dict[str, Any] = Depends(get_current_tenant_auth)):
    return do_not_call.list_numbers(resolve_tenant_scope(auth, tenant_id), search, limit)


@router.post("")
def add_numbers(req: AddNumbers, auth: Dict[str, Any] = Depends(get_current_tenant_auth)):
    tid = resolve_tenant_scope(auth, req.tenant_id)
    if len(req.phones) > do_not_call.MAX_PER_REQUEST:
        raise HTTPException(status_code=400, detail=f"Add at most {do_not_call.MAX_PER_REQUEST} numbers at a time.")
    return do_not_call.add(tid, req.phones, note=req.note)


@router.delete("")
def remove_number(phone: str = Query(..., max_length=20), tenant_id: Optional[str] = Query(None),
                  auth: Dict[str, Any] = Depends(get_current_tenant_auth)):
    if not do_not_call.remove(resolve_tenant_scope(auth, tenant_id), phone):
        raise HTTPException(status_code=404, detail="That number is not on the list.")
    return {"removed": True}
