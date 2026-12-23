-- Migration: 서버(service_role)만 데이터에 접근하도록 제한
--
-- 왜: Supabase는 public 스키마의 테이블과 함수를 anon·authenticated 역할에도 열어 둡니다.
-- RLS가 꺼져 있으면 공개용 anon 키만으로 문서 원문을 읽거나 delete_document_chunks를 호출할 수 있습니다.
-- 이 앱은 모든 DB 요청을 서버에서 service_role 키로 보내므로, 브라우저용 역할에는 권한이 필요 없습니다.
--
-- 앱 동작은 그대로입니다. service_role은 RLS를 우회하고, 아래에서 함수 실행 권한도 명시합니다.
-- 여러 번 실행해도 결과가 같습니다.

-- 1. RLS를 켜고 정책은 만들지 않습니다. 정책이 없으면 기본값은 전부 거부입니다.
ALTER TABLE documents       ENABLE ROW LEVEL SECURITY;
ALTER TABLE parent_chunks   ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories      ENABLE ROW LEVEL SECURITY;
ALTER TABLE faqs            ENABLE ROW LEVEL SECURITY;

-- 2. 테이블 권한도 회수합니다. TRUNCATE는 RLS의 검사를 받지 않고, 나중에 정책을 잘못 추가해도 한 겹이 더 남습니다.
REVOKE ALL ON documents, parent_chunks, document_chunks, categories, faqs FROM anon, authenticated;

-- 3. 함수는 기본으로 PUBLIC에 열려 있어 따로 닫습니다.
REVOKE EXECUTE ON FUNCTION vector_search(VECTOR, INT, FLOAT, UUID) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION upsert_chunks(UUID, JSONB)              FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION delete_document_chunks(UUID)            FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION trigger_ingest(UUID)                    FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION vector_search(VECTOR, INT, FLOAT, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION upsert_chunks(UUID, JSONB)              TO service_role;
GRANT EXECUTE ON FUNCTION delete_document_chunks(UUID)            TO service_role;
GRANT EXECUTE ON FUNCTION trigger_ingest(UUID)                    TO service_role;
