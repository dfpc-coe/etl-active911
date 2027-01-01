# CHANGELOG

## Emoji Cheatsheet
- :pencil2: doc updates
- :bug: when fixing a bug
- :rocket: when making general improvements
- :white_check_mark: when adding tests
- :arrow_up: when upgrading dependencies
- :tada: when adding new features

## Version History

### Pending Release

### v4.20.1

- :bug: Include the `call-for-service` parser file that was missing from v4.20.0

### v4.20.0

- :tada: Add the `call-for-service` details parser - untimed notes closed by a `CallForService` / `IncidentDetail` trailer
- :rocket: Notes without a time or author are written as paragraphs instead of a table

### v4.19.0

- :rocket: Performance improvements to A911 Export Parsing

### v4.18.0

- :arrow_up: Replace `jsonata` with `@tak-ps/jsonata` v2.5.0, a hardened build of the JSONata library

### v4.17.0

- :arrow_up: Update `@tak-ps/node-safeurl` to v1.11.0 - guards the connect address against DNS rebinding and drops credential headers on a cross-origin redirect
- :rocket: Pass the tag name to the release workflow through the environment & add a `.dockerignore`

### v4.16.0

- :tada: Add the `EventIcon` input - the icon an alert Event is created with when no `Icons` row sets one, chosen with the CloudTAK icon picker and defaulting to the `Service/911 Call` icon of the CloudTAK iconset
- :rocket: The Event type is only set when the Event is first created - an Event recategorised in CloudTAK keeps its type & a changed `EventType` no longer retypes existing Events

### v4.15.0

- :tada: Add a `Type` column to the `Icons` input - a MIL-STD-2525E Symbol ID, chosen with the CloudTAK type picker, that overrides the `EventType` for alerts matching the row

### v4.14.0

- :tada: Add the `Icons` input - JSONata queries evaluated against an alert, the first that matches sets the icon its Event is created with, chosen with the CloudTAK icon picker
- :rocket: Split `task.ts` into an Active911 interface client (`lib/active911.ts`) & alert helpers (`lib/alert.ts`) with no change in behaviour
- :bug: An alert row that isn't in the expected format is skipped & counted instead of dropping every later alert of its agency - an agency still fails when none of its rows are valid
- :bug: A failed lookup of existing Events is retried by the next alert instead of failing every remaining alert of the run
- :bug: A login answered with an HTTP error or a non-JSON body reports that instead of a JSON parse error
- :bug: A cached session is only replaced by a new login when Active911 rejects the request - not on a network failure or a server error
- :white_check_mark: Unit tests for responder, location & sent time parsing

### v4.13.0

- :arrow_up: Update Core Dependencies

### v4.12.0

- :arrow_up: Migrate to TS7 for blazing build times
- :arrow_up: Migrate off ESLint onto OXLint for blazing lint times
- :bug: Fix numerous small bugs in the codebase surfaced by OXLint

### v4.11.0

- :arrow_up: Update `@tak-ps/etl` to 11.x - Output schemas are published as named schemas, as required by CloudTAK v14

### v4.10.0

- :arrow_up: Update Core Dependencies

### v4.9.0

- :tada: Add the `EventType` input - the MIL-STD-2525E Symbol ID alert Events are created with, chosen with the CloudTAK type picker and defaulting to the Incident symbol

### v4.8.0

- :tada: Add the optional `FallbackCoordinates` input (`Latitude,Longitude`) - alerts Active911 could not locate are placed there instead of being skipped, with a `Position` note in the Event remarks
- :rocket: Alert metadata keeps the coordinates Active911 reported - coordinates taken from the place field are no longer written back over `lat`/`lon`
- :white_check_mark: Unit tests for alert placement

### v4.7.0

- :rocket: Simplify Event Sync & Let CloudTAK autoend events on expiry since Active911 never closes them

### v4.6.1

- :rocket: Add Event Sync

### v4.6.0

- :tada: Alerts are written directly to CloudTAK Events via the `@tak-ps/etl` SDK instead of being submitted as CoT - one Event per alert filed under the `active911` external ID, with the responders of each alert reconciled as Event Assignments (response as the role)
- :tada: Add the `ActiveHours` input (default `6`) - Active911 never closes an alert, so each Event is set to end that many hours after the alert was sent and alerts older than that are no longer polled
- :rocket: Alert priorities are mapped onto the Event priority scale and the address becomes the Event location
- :rocket: The Event ID & a digest of the last state written are cached in the layer ephemeral store so unchanged alerts cost no API calls; the Active911 session is merged into the same store
- :white_check_mark: Unit tests for the Event sync against an in-memory CloudTAK API
- :arrow_up: `@tak-ps/etl@^10.24.1`

### v4.5.2

- :rocket: Update `capabilities.json` to format version `1.1` - disables Legacy Styling and enforces the Layer Field Mapping UI

### v4.5.1

- :arrow_up: Update `@tak-ps/etl`

### v4.5.0

- :bug: `spillman`: a `Dispatch:` inside of a note - Active911 writes a `-` as `: ` - was taken for the closing `Dispatch:` trailer, dropping every note after it. Only the last `Dispatch:` with no note after it that is closed by a `|` or on its own line is the trailer
- :bug: `spillman`: timestamps are matched with any horizontal whitespace between their parts - a non-breaking space or tab in place of a space left the details unparsed
- :rocket: Log the number of alerts that each parser handled per agency - remarks that aren't a table while the log reports a parser other than `raw` come from a `remarks` template in the Layer styles, which replaces the remarks of the ETL
- :rocket: `DEBUG` logs the first 80 characters of details that weren't parsed with everything outside of printable ASCII shown as a code point
- :white_check_mark: `spillman`: notes are split the same with or without line breaks between them

### v4.4.0

- :rocket: Bump Version

### v4.3.0

- :rocket: Bump Version

### v4.2.0

- :tada: Parse the free text `details` of an alert into individual CAD notes - `spillman` & `dated-dash` formats are detected automatically or can be set per agency with the new `Parser` option, details in an unknown format are left as is
- :tada: Remarks are now Markdown with CAD notes rendered as a `Time | Author | Note` table - empty `Groups`/`Author` values are omitted and the template indentation is gone
- :rocket: Include the parsed notes as `metadata.narrative` so they can be used by Field Mappings
- :white_check_mark: Add parser tests & run them in the `Test` GitHub workflow
- :arrow_up: Update `undici` to `8`, `http-cookie-agent` to `8`, `tough-cookie` to `6` & `eslint` to `10.11`
- :bug: Use the `fetch` & `FormData` of `undici` for Active911 requests - the dispatcher of `undici@8` hangs the `fetch` built into Node 24

### v4.1.0

- :rocket: Cache the Active911 session (JWT, cookies & agency list) in the Layer ephemeral store and reuse it until it expires instead of logging in on every run - a rejected cached session triggers a single fresh login
- :bug: A failed login now throws `Active911 Login Failed` instead of continuing with an undefined token

### v4.0.0

- :rocket: Submit alerts as the named `alert` schema to the `/connection/:connection/submit` API instead of the legacy `/layer/:layer/cot` API
- :rocket: Include the raw Active911 alert as Feature `metadata` so it can be used by Field Mappings
- :arrow_up: Update `@tak-ps/etl` to `10.20.0`

### v3.19.0

- :bug: Active911 changes their export API

### v3.18.0

- :arrow_up: Update GH Actions

### v3.17.0

- :arrow_up: Update GH Actions

### v3.16.0

- :arrow_up: Update GH Actions

### v3.15.0

- :rocket: Add default compute

### v3.14.0

- :rocket: Add Capabilities Document
- :arrow_up: Update Core Dependencies

### v3.13.0

- :arrow_up: Update Core Dependencies

### v3.12.0

- :arrow_up: Update Core Dependencies

### v3.11.0

- :arrow_up: Update Core Dependencies

### v3.10.0

- :arrow_up: Update Core Dependencies

### v3.9.0

- :arrow_up: Update Core Dependencies

### v3.8.5

- :rocket: Update GH Actions - Fix ARN for workflow

### v3.8.4

- :rocket: Update GH Actions

### v3.8.3

- :rocket: Update GH Actions

### v3.8.2

- :rocket: Update GH Actions

### v3.8.1

- :rocket: Update GH Actions

### v3.8.0

- :rocket: Fix TimeZone parsing to UTC

### v3.7.0

- :tada: Show responders by link relation

### v3.6.0

- :arrow_up: Update Core Dependencies

### v3.6.0

- :arrow_up: Update Core Dependencies

### v3.6.0

- :arrow_up: Update Core Dependencies

### v3.5.0

- :rocket: Update Core Deps

### v3.4.0

- :rocket: Update Core Deps

### v3.3.0

- :bug: Add Base64 Message Parsing

### v3.2.0

- :arrow_up: Update NodeJS Version

### v3.1.1

- :arrow_up: Update ETL Deps

### v3.1.0

- :bug: Active Alert changed the export API

### v3.0.0

- :tada: Update to `CloudTAK@v6`

### v2.13.0

- :tada: Add flow and one more etl update

### v2.12.0

- :tada: Add support for dual schema

### v2.11.0

- :tada: Update to support capabilities response

### v2.10.0

- :tada: Stronger types and fix a couple date issues

### v2.9.0

- :rocket: Utilize new a911 Cookies for CSV request

### v2.8.0

- :rocket: More error messages to attempt login on

### v2.7.1

- :white_check_mark: Update GH Actions

### v2.7.0

- :rocket: Smarter Login Tracking

### v2.6.0

- :rocket: Parse Error Response

### v2.5.0

- :rocket: Store internal token to minimize login calls

### v2.4.2

- :bug: Squash a couple bugs related to agency filtering

### v2.4.1

- :bug: Fix build bugs

### v2.4.0

- :rocket: Add preliminary support for Agency filtering on a single account

### v2.3.3

- :arrow_up: Update Core Deps

### v2.3.2

- :arrow_up: Update ETL Base

### v2.3.1

- :rocket: Schema is instnace method

### v2.3.0

- :rocket: Use Task Helper fns

### v2.2.0

- :bug: Update to latest ETL Version

### v2.1.1

- :bug: Fix initial whitespace for clients who don't trim()

### v2.1.0

- :rocket: Update deps & remove subject prefix for more generic usage

### v2.0.0

- :rocket: Update to latest token strategy

### v1.7.0

- :rocket: Parse Staging Coordinates from `Place` field

### v1.6.0

- :rocket: Use GPS location

### v1.5.0

- :rocket: The Active911 API is horrible and their support makes it almost impossible to get setup
            Just mock their own UI calls is far simpler and works with any account

### v1.4.0

- :rocket: Migrate to TypeScript
- :tada: Fully support Headers & Params

### v1.3.0

- :tada: Pass HEADERS & PARAMS to ESRIDump

### v1.2.0

- :rocket: Write to CoT endpoint

### v1.1.1

- :rocket: Move to new environment location

### v1.1.0

- :rocket: Add ESRI-Dump@2

### v1.0.0

- :tada: Initial Commit
