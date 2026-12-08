import { MigrationInterface, QueryRunner } from 'typeorm';

export class GrantRestrictedAuditAccess1796577000000 implements MigrationInterface {
  name = 'GrantRestrictedAuditAccess1796577000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE FUNCTION clinic_api.record_auth_event(
        p_actor_id integer,
        p_event text
      )
      RETURNS text
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = pg_catalog, pg_temp
      AS $function$
      DECLARE
        v_audit_id bigint;
      BEGIN
        IF p_event IS NULL OR p_event NOT IN (
          'auth.login.succeeded',
          'auth.login.failed'
        ) THEN
          RAISE EXCEPTION 'Unsupported authentication event'
            USING ERRCODE = '22023';
        END IF;

        IF p_event = 'auth.login.succeeded' THEN
          PERFORM u.user_id
          FROM iam.users AS u
          JOIN iam.roles AS r
            ON r.role_id = u.role_id
          WHERE u.user_id = p_actor_id
            AND u.is_active = true
            AND r.name IN (
              'admin',
              'doctor',
              'receptionist'
            )
          FOR SHARE OF u;

          IF NOT FOUND THEN
            RAISE EXCEPTION 'Invalid authentication actor'
              USING ERRCODE = '42501';
          END IF;

          INSERT INTO audit.audit_logs (
            actor_user_id,
            event_type,
            outcome,
            resource_type,
            resource_id
          )
          VALUES (
            p_actor_id,
            p_event,
            'success',
            'user',
            p_actor_id::text
          )
          RETURNING audit_log_id
          INTO v_audit_id;
        ELSE
          IF p_actor_id IS NOT NULL THEN
            RAISE EXCEPTION
              'Failed login must not identify an unverified actor'
              USING ERRCODE = '22023';
          END IF;

          INSERT INTO audit.audit_logs (
            actor_user_id,
            event_type,
            outcome
          )
          VALUES (
            NULL,
            p_event,
            'failure'
          )
          RETURNING audit_log_id
          INTO v_audit_id;
        END IF;

        RETURN v_audit_id::text;
      END;
      $function$
    `);

    await queryRunner.query(`
      CREATE FUNCTION clinic_api.list_audit_events(
        p_actor_id integer,
        p_limit integer,
        p_offset integer
      )
      RETURNS jsonb
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = pg_catalog, pg_temp
      AS $function$
      DECLARE
        v_result jsonb;
      BEGIN
        PERFORM u.user_id
        FROM iam.users AS u
        JOIN iam.roles AS r
          ON r.role_id = u.role_id
        WHERE u.user_id = p_actor_id
          AND u.is_active = true
          AND r.name = 'admin'
        FOR SHARE OF u;

        IF NOT FOUND THEN
          RAISE EXCEPTION 'Administrator authorization required'
            USING ERRCODE = '42501';
        END IF;

        IF p_limit IS NULL
          OR p_offset IS NULL
          OR p_limit NOT BETWEEN 1 AND 100
          OR p_offset NOT BETWEEN 0 AND 100000
        THEN
          RAISE EXCEPTION 'Invalid audit pagination'
            USING ERRCODE = '22023';
        END IF;

        SELECT COALESCE(
          jsonb_agg(
            to_jsonb(q)
            ORDER BY
              q.occurred_at DESC,
              q.audit_log_id::bigint DESC
          ),
          '[]'::jsonb
        )
        INTO v_result
        FROM (
          SELECT
            a.audit_log_id::text AS audit_log_id,
            a.actor_user_id,
            r.name AS actor_role,
            a.event_type,
            a.outcome,
            a.resource_type,
            a.resource_id,
            a.occurred_at
          FROM audit.audit_logs AS a
          LEFT JOIN iam.users AS u
            ON u.user_id = a.actor_user_id
          LEFT JOIN iam.roles AS r
            ON r.role_id = u.role_id
          ORDER BY
            a.occurred_at DESC,
            a.audit_log_id DESC
          LIMIT p_limit
          OFFSET p_offset
        ) AS q;

        RETURN v_result;
      END;
      $function$
    `);

    await queryRunner.query(`
      CREATE FUNCTION clinic_api.get_appointment_status_history(
        p_actor_id integer,
        p_appointment_id integer
      )
      RETURNS jsonb
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = pg_catalog, pg_temp
      AS $function$
      DECLARE
        v_result jsonb;
        v_current_status text;
      BEGIN
        PERFORM u.user_id
        FROM iam.users AS u
        JOIN iam.roles AS r
          ON r.role_id = u.role_id
        WHERE u.user_id = p_actor_id
          AND u.is_active = true
          AND r.name = 'admin'
        FOR SHARE OF u;

        IF NOT FOUND THEN
          RAISE EXCEPTION 'Administrator authorization required'
            USING ERRCODE = '42501';
        END IF;

        IF p_appointment_id IS NULL
          OR p_appointment_id <= 0
        THEN
          RAISE EXCEPTION 'Invalid appointment identifier'
            USING ERRCODE = '22023';
        END IF;

        SELECT s.code
        INTO v_current_status
        FROM clinic.appointments AS a
        JOIN clinic.appointment_statuses AS s
          ON s.status_id = a.status_id
        WHERE a.appointment_id = p_appointment_id
        FOR SHARE OF a;

        IF NOT FOUND THEN
          RAISE EXCEPTION 'Appointment not found'
            USING ERRCODE = 'P0002';
        END IF;

        SELECT jsonb_build_object(
          'appointmentId',
          p_appointment_id,
          'currentStatus',
          v_current_status,
          'hasRecordedHistory',
          COUNT(*) > 0,
          'history',
          COALESCE(
            jsonb_agg(
              jsonb_build_object(
                'historyId',
                h.history_id::text,
                'previousStatus',
                ps.code,
                'newStatus',
                ns.code,
                'actorUserId',
                h.actor_user_id,
                'changedAt',
                h.changed_at
              )
              ORDER BY h.history_id
            ),
            '[]'::jsonb
          )
        )
        INTO v_result
        FROM audit.appointment_status_history AS h
        LEFT JOIN clinic.appointment_statuses AS ps
          ON ps.status_id = h.previous_status_id
        JOIN clinic.appointment_statuses AS ns
          ON ns.status_id = h.new_status_id
        WHERE h.appointment_id = p_appointment_id;

        RETURN v_result;
      END;
      $function$
    `);

    await queryRunner.query(`
      CREATE VIEW analytics.v_security_events_summary AS
      SELECT
        (
          a.occurred_at AT TIME ZONE 'Asia/Manila'
        )::date AS event_date,

        COUNT(*) FILTER (
          WHERE a.event_type = 'auth.login.succeeded'
            AND a.outcome = 'success'
        ) AS successful_logins,

        COUNT(*) FILTER (
          WHERE a.event_type = 'auth.login.failed'
            AND a.outcome = 'failure'
        ) AS failed_logins,

        COUNT(*) FILTER (
          WHERE a.event_type = 'security.authorization.denied'
            AND a.outcome = 'denied'
        ) AS authorization_denials,

        COUNT(*) AS total_security_events

      FROM audit.audit_logs AS a

      WHERE a.event_type IN (
        'auth.login.succeeded',
        'auth.login.failed',
        'security.authorization.denied'
      )

      GROUP BY
        (
          a.occurred_at AT TIME ZONE 'Asia/Manila'
        )::date
    `);

    await queryRunner.query(`
      CREATE FUNCTION clinic_api.get_security_events_summary(
        p_actor_id integer,
        p_from date,
        p_to date
      )
      RETURNS jsonb
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = pg_catalog, pg_temp
      AS $function$
      DECLARE
        v_result jsonb;
      BEGIN
        PERFORM u.user_id
        FROM iam.users AS u
        JOIN iam.roles AS r
          ON r.role_id = u.role_id
        WHERE u.user_id = p_actor_id
          AND u.is_active = true
          AND r.name = 'admin'
        FOR SHARE OF u;

        IF NOT FOUND THEN
          RAISE EXCEPTION 'Administrator authorization required'
            USING ERRCODE = '42501';
        END IF;

        IF p_from IS NULL OR p_to IS NULL THEN
          RAISE EXCEPTION 'Reporting dates are required'
            USING ERRCODE = '22023';
        END IF;

        IF NOT isfinite(p_from)
          OR NOT isfinite(p_to)
        THEN
          RAISE EXCEPTION 'Invalid reporting dates'
            USING ERRCODE = '22023';
        END IF;

        IF p_from < DATE '1900-01-01'
          OR p_to > DATE '2100-12-31'
          OR p_from > p_to
          OR p_to - p_from > 365
        THEN
          RAISE EXCEPTION 'Invalid reporting range'
            USING ERRCODE = '22023';
        END IF;

        SELECT COALESCE(
          jsonb_agg(
            to_jsonb(q)
            ORDER BY q.event_date
          ),
          '[]'::jsonb
        )
        INTO v_result
        FROM (
          SELECT
            p_from + g.day_offset AS event_date,
            COALESCE(v.successful_logins, 0)
              AS successful_logins,
            COALESCE(v.failed_logins, 0)
              AS failed_logins,
            COALESCE(v.authorization_denials, 0)
              AS authorization_denials,
            COALESCE(v.total_security_events, 0)
              AS total_security_events
          FROM generate_series(
            0,
            p_to - p_from
          ) AS g(day_offset)
          LEFT JOIN analytics.v_security_events_summary AS v
            ON v.event_date = p_from + g.day_offset
        ) AS q;

        RETURN v_result;
      END;
      $function$
    `);

    await queryRunner.query(`
      REVOKE ALL ON FUNCTION
        clinic_api.record_auth_event(integer, text),
        clinic_api.list_audit_events(integer, integer, integer),
        clinic_api.get_appointment_status_history(integer, integer),
        clinic_api.get_security_events_summary(integer, date, date)
      FROM PUBLIC
    `);

    await queryRunner.query(`
      REVOKE ALL ON
        analytics.v_security_events_summary
      FROM PUBLIC
    `);

    await queryRunner.query(`
      GRANT USAGE ON SCHEMA clinic_api
      TO
        clinic_audit_writer,
        clinic_audit_reader
    `);

    await queryRunner.query(`
      GRANT EXECUTE ON FUNCTION
        clinic_api.record_auth_event(integer, text)
      TO clinic_audit_writer
    `);

    await queryRunner.query(`
      GRANT EXECUTE ON FUNCTION
        clinic_api.list_audit_events(integer, integer, integer),
        clinic_api.get_appointment_status_history(integer, integer)
      TO clinic_audit_reader
    `);

    await queryRunner.query(`
      GRANT EXECUTE ON FUNCTION
        clinic_api.get_security_events_summary(integer, date, date)
      TO clinic_analytics_reader
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP FUNCTION clinic_api.get_security_events_summary(
        integer, date, date
      )
    `);

    await queryRunner.query(`
      DROP FUNCTION clinic_api.get_appointment_status_history(
        integer, integer
      )
    `);

    await queryRunner.query(`
      DROP FUNCTION clinic_api.list_audit_events(
        integer, integer, integer
      )
    `);

    await queryRunner.query(`
      DROP FUNCTION clinic_api.record_auth_event(
        integer, text
      )
    `);

    await queryRunner.query(`
      DROP VIEW analytics.v_security_events_summary
    `);

    await queryRunner.query(`
      REVOKE USAGE ON SCHEMA clinic_api
      FROM
        clinic_audit_writer,
        clinic_audit_reader
    `);
  }
}
