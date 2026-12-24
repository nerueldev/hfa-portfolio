-- Migration: 재색인할 때 새 청크가 모두 들어간 뒤에만 옛 청크를 지우는 함수
--
-- 왜: 지금까지는 옛 청크를 먼저 지우고 새 청크를 넣어서, 넣는 도중에 실패하면 문서가 빈 채로 남았습니다.
-- 앱은 새 청크를 나눠 넣은 다음 이 함수를 한 번 부릅니다. 함수 하나는 트랜잭션 하나라서
-- 옛 청크가 전부 지워지거나 하나도 지워지지 않습니다.
--
-- 새 코드보다 먼저 적용해야 합니다. 함수가 없으면 재색인은 실패하고 옛 색인이 그대로 남습니다.

CREATE OR REPLACE FUNCTION swap_document_chunks(
    doc_id UUID,
    keep_parent_ids UUID[],
    expected_chunks INT
) RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE
    found_chunks INT;
BEGIN
    -- 같은 문서를 동시에 재색인하면 서로의 청크를 지울 수 있으므로 문서 행을 잠가 순서를 세웁니다.
    PERFORM 1 FROM documents WHERE id = doc_id FOR UPDATE;

    SELECT count(*) INTO found_chunks
    FROM document_chunks
    WHERE document_id = doc_id AND parent_id = ANY(keep_parent_ids);

    IF expected_chunks < 1 OR found_chunks <> expected_chunks THEN
        RAISE EXCEPTION 'New index is incomplete: expected % chunks, found %', expected_chunks, found_chunks;
    END IF;

    DELETE FROM document_chunks
    WHERE document_id = doc_id AND (parent_id IS NULL OR parent_id <> ALL(keep_parent_ids));
    DELETE FROM parent_chunks
    WHERE document_id = doc_id AND id <> ALL(keep_parent_ids);
END;
$$;

REVOKE EXECUTE ON FUNCTION swap_document_chunks(UUID, UUID[], INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION swap_document_chunks(UUID, UUID[], INT) TO service_role;
